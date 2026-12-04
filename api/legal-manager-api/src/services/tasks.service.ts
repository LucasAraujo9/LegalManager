import type { AuditWriter } from '../lib/audit';
import { AppError, notFound } from '../lib/errors';
import type { Page } from '../repositories/clients.repository';
import type { TaskRecord, TasksRepo, TaskWrite } from '../repositories/tasks.repository';
import { datesError, type CreateTaskInput, type ListTasksQuery, type UpdateTaskInput } from '../validators/tasks';

const invalid = (path: string, message: string) =>
  new AppError(422, 'validation_error', 'Dados inválidos.', [{ path, message }]);

/** Regras de negócio de tarefas. Não conhece HTTP nem Supabase. */
export class TasksService {
  constructor(
    private readonly repo: TasksRepo,
    private readonly audit: AuditWriter,
    private readonly userId: string,
  ) {}

  list(q: ListTasksQuery): Promise<Page<TaskRecord>> {
    return this.repo.list(q);
  }

  async get(id: string): Promise<TaskRecord> {
    const task = await this.repo.get(id);
    if (!task) throw notFound('Tarefa não encontrada.');
    return task;
  }

  async create(input: CreateTaskInput): Promise<TaskRecord> {
    const write: TaskWrite = { ...input };
    await this.resolveLinks(write, null);
    if (input.status === 'completed') write.completed_at = new Date().toISOString();
    const created = await this.repo.create(write);
    await this.log('task.create', created, { after: created });
    return created;
  }

  async update(id: string, patch: UpdateTaskInput): Promise<TaskRecord> {
    const current = await this.get(id);

    const msg = datesError(
      patch.start_date !== undefined ? patch.start_date : current.start_date,
      patch.due_date !== undefined ? patch.due_date : current.due_date,
    );
    if (msg) throw invalid('due_date', msg);

    const write: TaskWrite = { ...patch };
    await this.resolveLinks(write, current);

    // Concluir preenche a data de conclusão; reabrir ou cancelar limpa.
    if (patch.status !== undefined && patch.status !== current.status) {
      write.completed_at = patch.status === 'completed' ? new Date().toISOString() : null;
    }

    const updated = await this.repo.update(id, write);
    if (!updated) throw notFound('Tarefa não encontrada.');
    await this.log('task.update', updated, { before: current, after: updated });
    return updated;
  }

  async remove(id: string): Promise<void> {
    const current = await this.get(id);
    if (!(await this.repo.softDelete(id))) throw notFound('Tarefa não encontrada.');
    await this.log('task.delete', current, { before: current });
  }

  /**
   * Valida responsável, cliente e processo (todos do escritório) e mantém coerência:
   * se só o processo for informado, o cliente é o do processo; se ambos, devem combinar.
   */
  private async resolveLinks(write: TaskWrite, current: TaskRecord | null): Promise<void> {
    if (write.assignee_id && write.assignee_id !== current?.assignee_id && !(await this.repo.profileExists(write.assignee_id))) {
      throw invalid('assignee_id', 'Responsável não encontrado neste escritório.');
    }
    if (write.client_id && write.client_id !== current?.client_id && !(await this.repo.clientExists(write.client_id))) {
      throw invalid('client_id', 'Cliente não encontrado.');
    }
    if (write.case_id && write.case_id !== current?.case_id) {
      const found = await this.repo.getCase(write.case_id);
      if (!found) throw invalid('case_id', 'Processo não encontrado.');
      if (write.client_id === undefined || write.client_id === null) write.client_id = found.client_id;
      else if (write.client_id !== found.client_id) throw invalid('case_id', 'O processo não pertence ao cliente selecionado.');
    }
  }

  private log(action: string, t: TaskRecord, changes: unknown): Promise<void> {
    return this.audit({ officeId: t.office_id, userId: this.userId, action, entityType: 'task', entityId: t.id, changes });
  }
}
