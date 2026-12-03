import { describe, expect, it, vi } from 'vitest';
import { MovementsService } from './movements.service';
import type { MovementRecord, MovementsRepo } from '../repositories/movements.repository';
import { createMovementSchema, updateMovementSchema } from '../validators/movements';

const record = (over: Partial<MovementRecord> = {}): MovementRecord => ({
  id: 'm1', office_id: 'o1', case_id: 'p1', movement_date: '2024-05-10T12:00:00-03:00', description: 'Juntada',
  source: 'manual', provider: null, external_id: null, created_at: '', ...over,
});

function setup(opts: { current?: MovementRecord | null; caseOk?: boolean } = {}) {
  const { current = record(), caseOk = true } = opts;
  const repo: MovementsRepo = {
    caseExists: vi.fn().mockResolvedValue(caseOk),
    list: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 50 }),
    get: vi.fn().mockResolvedValue(current),
    create: vi.fn().mockImplementation(async (_c, i) => record({ ...i })),
    update: vi.fn().mockImplementation(async (_c, _id, p) => record({ ...current, ...p })),
    softDelete: vi.fn().mockResolvedValue(true),
  };
  const audit = vi.fn().mockResolvedValue(undefined);
  return { repo, audit, service: new MovementsService(repo, audit, 'u1') };
}

describe('validação de movimentação', () => {
  it('data simples vira meio-dia de Brasília; data/hora ISO é mantida', () => {
    const a = createMovementSchema.safeParse({ movement_date: '2024-05-10', description: ' Juntada ' });
    expect(a.success && a.data.movement_date).toBe('2024-05-10T12:00:00-03:00');
    expect(a.success && a.data.description).toBe('Juntada');
    const b = createMovementSchema.safeParse({ movement_date: '2024-05-10T15:30:00Z', description: 'x' });
    expect(b.success && b.data.movement_date).toBe('2024-05-10T15:30:00Z');
  });

  it('rejeita data inválida, descrição vazia e PATCH vazio', () => {
    expect(createMovementSchema.safeParse({ movement_date: '10/05/2024', description: 'x' }).success).toBe(false);
    expect(createMovementSchema.safeParse({ movement_date: '2024-05-10', description: '  ' }).success).toBe(false);
    expect(updateMovementSchema.safeParse({}).success).toBe(false);
  });
});

describe('MovementsService', () => {
  it('cria movimentação manual e audita', async () => {
    const { service, audit } = setup();
    await service.create('p1', { movement_date: '2024-05-10T12:00:00-03:00', description: 'Juntada' });
    expect(audit).toHaveBeenCalledWith(expect.objectContaining({ action: 'movement.create', entityType: 'case_movement' }));
  });

  it('processo inexistente → 404 (lista e criação)', async () => {
    const { service, repo } = setup({ caseOk: false });
    await expect(service.list('p1', { page: 1, pageSize: 50 })).rejects.toMatchObject({ status: 404 });
    await expect(service.create('p1', { movement_date: 'x', description: 'y' })).rejects.toMatchObject({ status: 404 });
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('movimentação importada de integração não pode ser editada nem excluída (403)', async () => {
    const { service, repo } = setup({ current: record({ source: 'integration', provider: 'jusbrasil' }) });
    await expect(service.update('p1', 'm1', { description: 'novo' })).rejects.toMatchObject({ status: 403 });
    await expect(service.remove('p1', 'm1')).rejects.toMatchObject({ status: 403 });
    expect(repo.update).not.toHaveBeenCalled();
    expect(repo.softDelete).not.toHaveBeenCalled();
  });

  it('edita e exclui movimentação manual, com auditoria', async () => {
    const { service, repo, audit } = setup();
    await service.update('p1', 'm1', { description: 'Corrigida' });
    await service.remove('p1', 'm1');
    expect(repo.softDelete).toHaveBeenCalledWith('p1', 'm1');
    expect(audit).toHaveBeenCalledWith(expect.objectContaining({ action: 'movement.update' }));
    expect(audit).toHaveBeenCalledWith(expect.objectContaining({ action: 'movement.delete' }));
  });

  it('movimentação inexistente → 404', async () => {
    const { service } = setup({ current: null });
    await expect(service.update('p1', 'x', { description: 'a' })).rejects.toMatchObject({ status: 404 });
  });
});
