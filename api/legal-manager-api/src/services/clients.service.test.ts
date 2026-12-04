import { describe, expect, it, vi } from 'vitest';
import { ClientsService } from './clients.service';
import type { ClientRecord, ClientsRepo } from '../repositories/clients.repository';
import { createClientSchema, updateClientSchema } from '../validators/clients';

const record = (over: Partial<ClientRecord> = {}): ClientRecord => ({
  id: 'c1', office_id: 'o1', person_type: 'fisica', name: 'Maria', document: '52998224725',
  email: null, phone: null, address: null, notes: null, status: 'active',
  created_at: '', updated_at: '', ...over,
});

function setup(current: ClientRecord | null = record(), cases = 0) {
  const repo: ClientsRepo = {
    list: vi.fn(),
    get: vi.fn().mockResolvedValue(current),
    create: vi.fn().mockImplementation(async (i) => record({ ...i })),
    update: vi.fn().mockImplementation(async (_id, p) => record({ ...current, ...p })),
    countActiveCases: vi.fn().mockResolvedValue(cases),
    softDelete: vi.fn().mockResolvedValue(true),
  };
  const audit = vi.fn().mockResolvedValue(undefined);
  return { repo, audit, service: new ClientsService(repo, audit, 'u1') };
}

describe('validação de cliente', () => {
  it('normaliza o CPF (remove máscara) e aceita pessoa física válida', () => {
    const r = createClientSchema.safeParse({ person_type: 'fisica', name: ' Maria ', document: '529.982.247-25' });
    expect(r.success && r.data.document).toBe('52998224725');
    expect(r.success && r.data.name).toBe('Maria');
  });

  it('rejeita CPF inválido e CNPJ usado em pessoa física', () => {
    expect(createClientSchema.safeParse({ person_type: 'fisica', name: 'A', document: '111.111.111-11' }).success).toBe(false);
    expect(createClientSchema.safeParse({ person_type: 'fisica', name: 'A', document: '11.222.333/0001-81' }).success).toBe(false);
  });

  it('aceita pessoa jurídica com CNPJ numérico e alfanumérico', () => {
    expect(createClientSchema.safeParse({ person_type: 'juridica', name: 'X', document: '11.222.333/0001-81' }).success).toBe(true);
    expect(createClientSchema.safeParse({ person_type: 'juridica', name: 'X', document: '12.ABC.345/01DE-35' }).success).toBe(true);
  });

  it('documento e e-mail vazios viram null; e-mail inválido é rejeitado', () => {
    const ok = createClientSchema.safeParse({ person_type: 'fisica', name: 'A', document: '', email: '' });
    expect(ok.success && ok.data.document).toBeNull();
    expect(ok.success && ok.data.email).toBeNull();
    expect(createClientSchema.safeParse({ person_type: 'fisica', name: 'A', email: 'xx' }).success).toBe(false);
  });

  it('PATCH vazio é rejeitado', () => {
    expect(updateClientSchema.safeParse({}).success).toBe(false);
  });
});

describe('ClientsService', () => {
  it('cria cliente e registra auditoria', async () => {
    const { service, audit } = setup();
    await service.create({ person_type: 'fisica', name: 'Maria', document: '52998224725' });
    expect(audit).toHaveBeenCalledWith(expect.objectContaining({ action: 'client.create', userId: 'u1', officeId: 'o1' }));
  });

  it('get de cliente inexistente → 404', async () => {
    const { service } = setup(null);
    await expect(service.get('x')).rejects.toMatchObject({ status: 404 });
  });

  it('update revalida documento contra o tipo final', async () => {
    const { service, repo } = setup(record({ person_type: 'fisica', document: '52998224725' }));
    // trocar para jurídica mantendo CPF => CNPJ inválido
    await expect(service.update('c1', { person_type: 'juridica' })).rejects.toMatchObject({ status: 422 });
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('update sem mexer em tipo/documento não revalida', async () => {
    const { service, repo } = setup(record({ document: '00000000000' })); // legado inválido
    await service.update('c1', { name: 'Novo nome' });
    expect(repo.update).toHaveBeenCalled();
  });

  it('exclusão com processos vinculados → 409 e nada é apagado', async () => {
    const { service, repo } = setup(record(), 2);
    await expect(service.remove('c1')).rejects.toMatchObject({ status: 409, code: 'client_has_cases' });
    expect(repo.softDelete).not.toHaveBeenCalled();
  });

  it('exclusão sem vínculos faz soft delete e audita', async () => {
    const { service, repo, audit } = setup(record(), 0);
    await service.remove('c1');
    expect(repo.softDelete).toHaveBeenCalledWith('c1');
    expect(audit).toHaveBeenCalledWith(expect.objectContaining({ action: 'client.delete' }));
  });
});
