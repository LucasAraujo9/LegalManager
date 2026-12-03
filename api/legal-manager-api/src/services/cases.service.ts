import type { AuditWriter } from '../lib/audit';
import { AppError, notFound } from '../lib/errors';
import type { CaseRecord, CasesRepo } from '../repositories/cases.repository';
import type { Page } from '../repositories/clients.repository';
import type { CreateCaseInput, ListCasesQuery, UpdateCaseInput } from '../validators/cases';

const invalid = (path: string, message: string) =>
  new AppError(422, 'validation_error', 'Dados inválidos.', [{ path, message }]);

/** Regras de negócio de processos. Não conhece HTTP nem Supabase. */
export class CasesService {
  constructor(
    private readonly repo: CasesRepo,
    private readonly audit: AuditWriter,
    private readonly userId: string,
  ) {}

  list(q: ListCasesQuery): Promise<Page<CaseRecord>> {
    return this.repo.list(q);
  }

  async get(id: string): Promise<CaseRecord> {
    const found = await this.repo.get(id);
    if (!found) throw notFound('Processo não encontrado.');
    return found;
  }

  async create(input: CreateCaseInput): Promise<CaseRecord> {
    await this.assertClient(input.client_id);
    await this.assertResponsible(input.responsible_id);
    const created = await this.repo.create(input);
    await this.log('case.create', created, { after: created });
    return created;
  }

  async update(id: string, patch: UpdateCaseInput): Promise<CaseRecord> {
    const current = await this.get(id);
    if (patch.client_id && patch.client_id !== current.client_id) await this.assertClient(patch.client_id);
    if (patch.responsible_id && patch.responsible_id !== current.responsible_id) {
      await this.assertResponsible(patch.responsible_id);
    }
    const updated = await this.repo.update(id, patch);
    if (!updated) throw notFound('Processo não encontrado.');
    await this.log('case.update', updated, { before: current, after: updated });
    return updated;
  }

  /** Soft delete. Para encerrar um processo sem apagar o histórico, use status "archived" ou "closed". */
  async remove(id: string): Promise<void> {
    const current = await this.get(id);
    if (!(await this.repo.softDelete(id))) throw notFound('Processo não encontrado.');
    await this.log('case.delete', current, { before: current });
  }

  private async assertClient(clientId: string): Promise<void> {
    if (!(await this.repo.clientExists(clientId))) throw invalid('client_id', 'Cliente não encontrado.');
  }

  private async assertResponsible(profileId: string | null | undefined): Promise<void> {
    if (profileId && !(await this.repo.profileExists(profileId))) {
      throw invalid('responsible_id', 'Advogado responsável não encontrado neste escritório.');
    }
  }

  private log(action: string, c: CaseRecord, changes: unknown): Promise<void> {
    return this.audit({ officeId: c.office_id, userId: this.userId, action, entityType: 'legal_case', entityId: c.id, changes });
  }
}
