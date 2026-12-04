import type { AuditWriter } from '../lib/audit';
import { AppError, notFound } from '../lib/errors';
import type { Page } from '../repositories/clients.repository';
import type { MovementRecord, MovementsRepo } from '../repositories/movements.repository';
import type { CreateMovementInput, ListMovementsQuery, UpdateMovementInput } from '../validators/movements';

/** Regras de negócio das movimentações. Não conhece HTTP nem Supabase. */
export class MovementsService {
  constructor(
    private readonly repo: MovementsRepo,
    private readonly audit: AuditWriter,
    private readonly userId: string,
  ) {}

  async list(caseId: string, q: ListMovementsQuery): Promise<Page<MovementRecord>> {
    await this.assertCase(caseId);
    return this.repo.list(caseId, q);
  }

  async create(caseId: string, input: CreateMovementInput): Promise<MovementRecord> {
    await this.assertCase(caseId);
    const created = await this.repo.create(caseId, input);
    await this.log('movement.create', created, { after: created });
    return created;
  }

  async update(caseId: string, id: string, patch: UpdateMovementInput): Promise<MovementRecord> {
    const current = await this.getEditable(caseId, id);
    const updated = await this.repo.update(caseId, id, patch);
    if (!updated) throw notFound('Movimentação não encontrada.');
    await this.log('movement.update', updated, { before: current, after: updated });
    return updated;
  }

  async remove(caseId: string, id: string): Promise<void> {
    const current = await this.getEditable(caseId, id);
    if (!(await this.repo.softDelete(caseId, id))) throw notFound('Movimentação não encontrada.');
    await this.log('movement.delete', current, { before: current });
  }

  private async assertCase(caseId: string): Promise<void> {
    if (!(await this.repo.caseExists(caseId))) throw notFound('Processo não encontrado.');
  }

  /** Movimentações importadas de integrações são registro fiel da origem: não podem ser editadas à mão. */
  private async getEditable(caseId: string, id: string): Promise<MovementRecord> {
    const current = await this.repo.get(caseId, id);
    if (!current) throw notFound('Movimentação não encontrada.');
    if (current.source !== 'manual') {
      throw new AppError(403, 'forbidden', 'Movimentações importadas de integrações não podem ser editadas nem excluídas manualmente.');
    }
    return current;
  }

  private log(action: string, m: MovementRecord, changes: unknown): Promise<void> {
    return this.audit({ officeId: m.office_id, userId: this.userId, action, entityType: 'case_movement', entityId: m.id, changes });
  }
}
