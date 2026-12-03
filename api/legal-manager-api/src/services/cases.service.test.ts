import { describe, expect, it, vi } from 'vitest';
import { CasesService } from './cases.service';
import type { CaseRecord, CasesRepo } from '../repositories/cases.repository';
import { createCaseSchema, normalizeCnj, updateCaseSchema } from '../validators/cases';

const CLIENT = '11111111-1111-4111-8111-111111111111';
const USER = '22222222-2222-4222-8222-222222222222';

const record = (over: Partial<CaseRecord> = {}): CaseRecord => ({
  id: 'p1', office_id: 'o1', client_id: CLIENT, cnj_number: null, title: 'Ação', court: null, instance: null,
  court_division: null, district: null, legal_area: null, case_class: null, subject: null, opposing_party: null,
  responsible_id: null, distribution_date: null, status: 'active', notes: null, created_at: '', updated_at: '', ...over,
});

function setup(opts: { current?: CaseRecord | null; clientOk?: boolean; profileOk?: boolean } = {}) {
  const { current = record(), clientOk = true, profileOk = true } = opts;
  const repo: CasesRepo = {
    list: vi.fn(),
    get: vi.fn().mockResolvedValue(current),
    create: vi.fn().mockImplementation(async (i) => record({ ...i })),
    update: vi.fn().mockImplementation(async (_id, p) => record({ ...current, ...p })),
    softDelete: vi.fn().mockResolvedValue(true),
    clientExists: vi.fn().mockResolvedValue(clientOk),
    profileExists: vi.fn().mockResolvedValue(profileOk),
  };
  const audit = vi.fn().mockResolvedValue(undefined);
  return { repo, audit, service: new CasesService(repo, audit, 'u1') };
}

describe('validação de processo', () => {
  const base = { client_id: CLIENT, title: 'Ação de cobrança' };

  it('aceita CNJ com máscara e formata CNJ digitado só com números', () => {
    expect(normalizeCnj('00020802520125150049')).toBe('0002080-25.2012.5.15.0049');
    const r = createCaseSchema.safeParse({ ...base, cnj_number: '00020802520125150049' });
    expect(r.success && r.data.cnj_number).toBe('0002080-25.2012.5.15.0049');
  });

  it('rejeita CNJ com dígito verificador errado; vazio vira null', () => {
    expect(createCaseSchema.safeParse({ ...base, cnj_number: '0002080-26.2012.5.15.0049' }).success).toBe(false);
    const r = createCaseSchema.safeParse({ ...base, cnj_number: '' });
    expect(r.success && r.data.cnj_number).toBeNull();
  });

  it('rejeita situação desconhecida, data inválida e PATCH vazio', () => {
    expect(createCaseSchema.safeParse({ ...base, status: 'foo' }).success).toBe(false);
    expect(createCaseSchema.safeParse({ ...base, distribution_date: '31/12/2024' }).success).toBe(false);
    expect(updateCaseSchema.safeParse({}).success).toBe(false);
  });

  it('campos opcionais vazios viram null', () => {
    const r = createCaseSchema.safeParse({ ...base, court: '', responsible_id: '' });
    expect(r.success && r.data.court).toBeNull();
    expect(r.success && r.data.responsible_id).toBeNull();
  });
});

describe('CasesService', () => {
  it('cria processo e audita', async () => {
    const { service, audit } = setup();
    await service.create({ client_id: CLIENT, title: 'Ação' } as never);
    expect(audit).toHaveBeenCalledWith(expect.objectContaining({ action: 'case.create', entityType: 'legal_case' }));
  });

  it('recusa cliente inexistente (ou de outro escritório) com 422 no campo client_id', async () => {
    const { service, repo } = setup({ clientOk: false });
    await expect(service.create({ client_id: CLIENT, title: 'x' } as never)).rejects.toMatchObject({
      status: 422, details: [{ path: 'client_id' }],
    });
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('recusa responsável que não é do escritório', async () => {
    const { service } = setup({ profileOk: false });
    await expect(service.create({ client_id: CLIENT, title: 'x', responsible_id: USER } as never)).rejects.toMatchObject({
      status: 422, details: [{ path: 'responsible_id' }],
    });
  });

  it('update só revalida cliente quando ele muda', async () => {
    const { service, repo } = setup();
    await service.update('p1', { title: 'Novo' });
    expect(repo.clientExists).not.toHaveBeenCalled();
    await service.update('p1', { client_id: '33333333-3333-4333-8333-333333333333' });
    expect(repo.clientExists).toHaveBeenCalled();
  });

  it('processo inexistente → 404', async () => {
    const { service } = setup({ current: null });
    await expect(service.get('x')).rejects.toMatchObject({ status: 404 });
    await expect(service.update('x', { title: 'a' })).rejects.toMatchObject({ status: 404 });
  });

  it('exclusão faz soft delete e audita', async () => {
    const { service, repo, audit } = setup();
    await service.remove('p1');
    expect(repo.softDelete).toHaveBeenCalledWith('p1');
    expect(audit).toHaveBeenCalledWith(expect.objectContaining({ action: 'case.delete' }));
  });
});
