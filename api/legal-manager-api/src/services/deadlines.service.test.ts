import { describe, expect, it, vi } from 'vitest';
import { addDays, todayBr } from '../lib/dates';
import { DeadlinesService } from './deadlines.service';
import type { DeadlineRecord, DeadlinesRepo } from '../repositories/deadlines.repository';
import { createDeadlineSchema, updateDeadlineSchema } from '../validators/deadlines';

const CASE = '22222222-2222-4222-8222-222222222222';
const USER = '33333333-3333-4333-8333-333333333333';

const record = (over: Partial<DeadlineRecord> = {}): DeadlineRecord => ({
  id: 'd1', office_id: 'o1', kind: 'internal', description: 'Revisar peça', due_date: '2024-06-10', case_id: null,
  assignee_id: null, status: 'pending', completed_at: null, notes: null, created_at: '', updated_at: '', ...over,
});

function setup(opts: { current?: DeadlineRecord | null; caseOk?: boolean; profileOk?: boolean } = {}) {
  const { current = record(), caseOk = true, profileOk = true } = opts;
  const repo: DeadlinesRepo = {
    list: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 20 }),
    get: vi.fn().mockResolvedValue(current),
    create: vi.fn().mockImplementation(async (i) => record({ ...i } as Partial<DeadlineRecord>)),
    update: vi.fn().mockImplementation(async (_id, p) => record({ ...current, ...p } as Partial<DeadlineRecord>)),
    softDelete: vi.fn().mockResolvedValue(true),
    caseExists: vi.fn().mockResolvedValue(caseOk),
    profileExists: vi.fn().mockResolvedValue(profileOk),
  };
  const audit = vi.fn().mockResolvedValue(undefined);
  return { repo, audit, service: new DeadlinesService(repo, audit, 'u1', () => '2024-06-05') };
}

describe('datas', () => {
  it('addDays atravessa mês e ano sem erro de fuso', () => {
    expect(addDays('2024-01-30', 3)).toBe('2024-02-02');
    expect(addDays('2024-12-30', 5)).toBe('2025-01-04');
    expect(addDays('2024-03-10', 0)).toBe('2024-03-10');
  });

  it('todayBr usa o dia de Brasília (23h em Brasília ainda é "hoje" mesmo já sendo amanhã em UTC)', () => {
    expect(todayBr(new Date('2024-06-05T02:30:00Z'))).toBe('2024-06-04');
    expect(todayBr(new Date('2024-06-05T12:00:00Z'))).toBe('2024-06-05');
  });
});

describe('validação de prazo', () => {
  it('prazo processual exige processo; interno não', () => {
    expect(createDeadlineSchema.safeParse({ kind: 'procedural', description: 'Contestação', due_date: '2024-06-10' }).success).toBe(false);
    expect(createDeadlineSchema.safeParse({ kind: 'procedural', description: 'Contestação', due_date: '2024-06-10', case_id: CASE }).success).toBe(true);
    expect(createDeadlineSchema.safeParse({ kind: 'internal', description: 'Revisar', due_date: '2024-06-10' }).success).toBe(true);
  });

  it('exige data de vencimento válida (o sistema nunca a calcula) e tipo/situação conhecidos', () => {
    expect(createDeadlineSchema.safeParse({ kind: 'internal', description: 'x' }).success).toBe(false);
    expect(createDeadlineSchema.safeParse({ kind: 'internal', description: 'x', due_date: '10/06/2024' }).success).toBe(false);
    expect(createDeadlineSchema.safeParse({ kind: 'outro', description: 'x', due_date: '2024-06-10' }).success).toBe(false);
    expect(updateDeadlineSchema.safeParse({}).success).toBe(false);
  });
});

describe('DeadlinesService', () => {
  it('a lista repassa o "hoje" de Brasília ao repositório', async () => {
    const { service, repo } = setup();
    const q = { view: 'overdue' as const, days: 7, page: 1, pageSize: 20 };
    await service.list(q);
    expect(repo.list).toHaveBeenCalledWith(q, '2024-06-05');
  });

  it('cria prazo e audita; recusa processo/responsável inexistentes', async () => {
    const { service, audit } = setup();
    await service.create({ kind: 'procedural', description: 'Contestação', due_date: '2024-06-20', case_id: CASE });
    expect(audit).toHaveBeenCalledWith(expect.objectContaining({ action: 'deadline.create', entityType: 'deadline' }));

    await expect(setup({ caseOk: false }).service.create({ kind: 'procedural', description: 'x', due_date: '2024-06-20', case_id: CASE }))
      .rejects.toMatchObject({ status: 422, details: [{ path: 'case_id' }] });
    await expect(setup({ profileOk: false }).service.create({ kind: 'internal', description: 'x', due_date: '2024-06-20', assignee_id: USER }))
      .rejects.toMatchObject({ details: [{ path: 'assignee_id' }] });
  });

  it('cumprir preenche completed_at; reabrir limpa; sem mudar status não mexe', async () => {
    const { service, repo } = setup();
    await service.update('d1', { status: 'done' });
    expect(repo.update).toHaveBeenLastCalledWith('d1', expect.objectContaining({ status: 'done', completed_at: expect.any(String) }));

    const done = setup({ current: record({ status: 'done', completed_at: '2024-06-01T00:00:00Z' }) });
    await done.service.update('d1', { status: 'pending' });
    expect(done.repo.update).toHaveBeenLastCalledWith('d1', expect.objectContaining({ completed_at: null }));
    await done.service.update('d1', { description: 'Outro texto' });
    expect(done.repo.update).toHaveBeenLastCalledWith('d1', { description: 'Outro texto' });
  });

  it('PATCH não deixa um prazo virar processual sem processo, nem remover o processo de um processual', async () => {
    const internal = setup();
    await expect(internal.service.update('d1', { kind: 'procedural' })).rejects.toMatchObject({ status: 422, details: [{ path: 'case_id' }] });

    const procedural = setup({ current: record({ kind: 'procedural', case_id: CASE }) });
    await expect(procedural.service.update('d1', { case_id: null })).rejects.toMatchObject({ status: 422 });
    expect(procedural.repo.update).not.toHaveBeenCalled();
    // virar interno e remover o processo ao mesmo tempo é permitido
    await procedural.service.update('d1', { kind: 'internal', case_id: null });
    expect(procedural.repo.update).toHaveBeenCalled();
  });

  it('prazo inexistente → 404; exclusão faz soft delete e audita', async () => {
    await expect(setup({ current: null }).service.get('x')).rejects.toMatchObject({ status: 404 });
    const { service, repo, audit } = setup();
    await service.remove('d1');
    expect(repo.softDelete).toHaveBeenCalledWith('d1');
    expect(audit).toHaveBeenCalledWith(expect.objectContaining({ action: 'deadline.delete' }));
  });
});
