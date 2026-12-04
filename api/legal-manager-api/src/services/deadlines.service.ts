import type { AuditWriter } from '../lib/audit';
import { todayBr } from '../lib/dates';
import { AppError, notFound } from '../lib/errors';
import type { Page } from '../repositories/clients.repository';
import type { DeadlineRecord, DeadlinesRepo, DeadlineWrite } from '../repositories/deadlines.repository';
import {
  PROCEDURAL_NEEDS_CASE,
  type CreateDeadlineInput,
  type ListDeadlinesQuery,
  type UpdateDeadlineInput,
} from '../validators/deadlines';

const invalid = (path: string, message: string) =>
  new AppError(422, 'validation_error', 'Dados inválidos.', [{ path, message }]);

/**
 * Regras de negócio de prazos. Não conhece HTTP nem Supabase.
 * IMPORTANTE: este service NUNCA calcula datas de prazos processuais — a data de vencimento
 * é informada e validada pelo advogado (feriados, suspensões e legislação aplicável).
 */
export class DeadlinesService {
  constructor(
    private readonly repo: DeadlinesRepo,
    private readonly audit: AuditWriter,
    private readonly userId: string,
    private readonly today: () => string = todayBr,
  ) {}

  list(q: ListDeadlinesQuery): Promise<Page<DeadlineRecord>> {
    return this.repo.list(q, this.today());
  }

  async get(id: string): Promise<DeadlineRecord> {
    const found = await this.repo.get(id);
    if (!found) throw notFound('Prazo não encontrado.');
    return found;
  }

  async create(input: CreateDeadlineInput): Promise<DeadlineRecord> {
    const write: DeadlineWrite = { ...input };
    await this.assertLinks(write, null);
    if (input.status === 'done') write.completed_at = new Date().toISOString();
    const created = await this.repo.create(write);
    await this.log('deadline.create', created, { after: created });
    return created;
  }

  async update(id: string, patch: UpdateDeadlineInput): Promise<DeadlineRecord> {
    const current = await this.get(id);

    // Regra "processual exige processo" sobre o resultado final.
    const kind = patch.kind ?? current.kind;
    const caseId = patch.case_id !== undefined ? patch.case_id : current.case_id;
    if (kind === 'procedural' && !caseId) throw invalid('case_id', PROCEDURAL_NEEDS_CASE);

    const write: DeadlineWrite = { ...patch };
    await this.assertLinks(write, current);

    // Cumprir registra a data; reabrir limpa.
    if (patch.status !== undefined && patch.status !== current.status) {
      write.completed_at = patch.status === 'done' ? new Date().toISOString() : null;
    }

    const updated = await this.repo.update(id, write);
    if (!updated) throw notFound('Prazo não encontrado.');
    await this.log('deadline.update', updated, { before: current, after: updated });
    return updated;
  }

  async remove(id: string): Promise<void> {
    const current = await this.get(id);
    if (!(await this.repo.softDelete(id))) throw notFound('Prazo não encontrado.');
    await this.log('deadline.delete', current, { before: current });
  }

  private async assertLinks(write: DeadlineWrite, current: DeadlineRecord | null): Promise<void> {
    if (write.case_id && write.case_id !== current?.case_id && !(await this.repo.caseExists(write.case_id))) {
      throw invalid('case_id', 'Processo não encontrado.');
    }
    if (write.assignee_id && write.assignee_id !== current?.assignee_id && !(await this.repo.profileExists(write.assignee_id))) {
      throw invalid('assignee_id', 'Responsável não encontrado neste escritório.');
    }
  }

  private log(action: string, d: DeadlineRecord, changes: unknown): Promise<void> {
    return this.audit({ officeId: d.office_id, userId: this.userId, action, entityType: 'deadline', entityId: d.id, changes });
  }
}
