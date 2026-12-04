import { describe, expect, it, vi } from 'vitest';
import { TasksService } from './tasks.service';
import type { TaskRecord, TasksRepo } from '../repositories/tasks.repository';
import { createTaskSchema, updateTaskSchema } from '../validators/tasks';

const CLIENT = '11111111-1111-4111-8111-111111111111';
const CASE = '22222222-2222-4222-8222-222222222222';
const USER = '33333333-3333-4333-8333-333333333333';

const record = (over: Partial<TaskRecord> = {}): TaskRecord => ({
  id: 't1', office_id: 'o1', title: 'Protocolar petição', description: null, priority: 'medium', status: 'pending',
  assignee_id: null, client_id: null, case_id: null, start_date: null, due_date: null, completed_at: null,
  created_at: '', updated_at: '', ...over,
});

function setup(opts: { current?: TaskRecord | null; caseClient?: string | null; clientOk?: boolean; profileOk?: boolean } = {}) {
  const { current = record(), caseClient = CLIENT, clientOk = true, profileOk = true } = opts;
  const repo: TasksRepo = {
    list: vi.fn(),
    get: vi.fn().mockResolvedValue(current),
    create: vi.fn().mockImplementation(async (i) => record({ ...i } as Partial<TaskRecord>)),
    update: vi.fn().mockImplementation(async (_id, p) => record({ ...current, ...p } as Partial<TaskRecord>)),
    softDelete: vi.fn().mockResolvedValue(true),
    clientExists: vi.fn().mockResolvedValue(clientOk),
    getCase: vi.fn().mockResolvedValue(caseClient ? { id: CASE, client_id: caseClient } : null),
    profileExists: vi.fn().mockResolvedValue(profileOk),
  };
  const audit = vi.fn().mockResolvedValue(undefined);
  return { repo, audit, service: new TasksService(repo, audit, 'u1') };
}

describe('validação de tarefa', () => {
  it('aceita tarefa mínima e normaliza vazios para null', () => {
    const r = createTaskSchema.safeParse({ title: ' Ligar ao cliente ', due_date: '', assignee_id: '' });
    expect(r.success && r.data.title).toBe('Ligar ao cliente');
    expect(r.success && r.data.due_date).toBeNull();
    expect(r.success && r.data.assignee_id).toBeNull();
  });

  it('rejeita prioridade/status inválidos, data de conclusão antes do início e PATCH vazio', () => {
    expect(createTaskSchema.safeParse({ title: 'x', priority: 'critica' }).success).toBe(false);
    expect(createTaskSchema.safeParse({ title: 'x', status: 'feita' }).success).toBe(false);
    expect(createTaskSchema.safeParse({ title: 'x', start_date: '2024-05-10', due_date: '2024-05-01' }).success).toBe(false);
    expect(updateTaskSchema.safeParse({}).success).toBe(false);
  });
});

describe('TasksService', () => {
  it('cria tarefa e audita', async () => {
    const { service, audit } = setup();
    await service.create({ title: 'x' });
    expect(audit).toHaveBeenCalledWith(expect.objectContaining({ action: 'task.create', entityType: 'task' }));
  });

  it('criar já concluída preenche completed_at', async () => {
    const { service, repo } = setup();
    await service.create({ title: 'x', status: 'completed' });
    expect(repo.create).toHaveBeenCalledWith(expect.objectContaining({ completed_at: expect.any(String) }));
  });

  it('informando só o processo, o cliente é preenchido a partir dele', async () => {
    const { service, repo } = setup();
    await service.create({ title: 'x', case_id: CASE });
    expect(repo.create).toHaveBeenCalledWith(expect.objectContaining({ client_id: CLIENT, case_id: CASE }));
  });

  it('recusa processo que não pertence ao cliente informado', async () => {
    const { service } = setup({ caseClient: '99999999-9999-4999-8999-999999999999' });
    await expect(service.create({ title: 'x', case_id: CASE, client_id: CLIENT })).rejects.toMatchObject({
      status: 422, details: [{ path: 'case_id' }],
    });
  });

  it('recusa responsável, cliente ou processo inexistentes (outro escritório)', async () => {
    await expect(setup({ profileOk: false }).service.create({ title: 'x', assignee_id: USER })).rejects.toMatchObject({ details: [{ path: 'assignee_id' }] });
    await expect(setup({ clientOk: false }).service.create({ title: 'x', client_id: CLIENT })).rejects.toMatchObject({ details: [{ path: 'client_id' }] });
    await expect(setup({ caseClient: null }).service.create({ title: 'x', case_id: CASE })).rejects.toMatchObject({ details: [{ path: 'case_id' }] });
  });

  it('concluir preenche completed_at; reabrir limpa; sem mudar status, não mexe', async () => {
    const { service, repo } = setup();
    await service.update('t1', { status: 'completed' });
    expect(repo.update).toHaveBeenLastCalledWith('t1', expect.objectContaining({ status: 'completed', completed_at: expect.any(String) }));

    const done = setup({ current: record({ status: 'completed', completed_at: '2024-01-01T00:00:00Z' }) });
    await done.service.update('t1', { status: 'in_progress' });
    expect(done.repo.update).toHaveBeenLastCalledWith('t1', expect.objectContaining({ completed_at: null }));
    await done.service.update('t1', { title: 'Novo título' });
    expect(done.repo.update).toHaveBeenLastCalledWith('t1', { title: 'Novo título' });
  });

  it('update valida datas contra o registro atual', async () => {
    const { service, repo } = setup({ current: record({ start_date: '2024-06-10' }) });
    await expect(service.update('t1', { due_date: '2024-06-01' })).rejects.toMatchObject({ status: 422 });
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('tarefa inexistente → 404; exclusão faz soft delete e audita', async () => {
    await expect(setup({ current: null }).service.get('x')).rejects.toMatchObject({ status: 404 });
    const { service, repo, audit } = setup();
    await service.remove('t1');
    expect(repo.softDelete).toHaveBeenCalledWith('t1');
    expect(audit).toHaveBeenCalledWith(expect.objectContaining({ action: 'task.delete' }));
  });
});
