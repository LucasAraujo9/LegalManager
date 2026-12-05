import { describe, expect, it, vi } from 'vitest';
import type { LocalUser } from '../lib/local-jwt';
import { verifyPassword } from '../lib/password';
import type { MemberRecord, MembersRepo } from '../repositories/members.repository';
import { createMemberSchema, resetPasswordSchema, updateMemberSchema } from '../validators/members';
import { MembersService } from './members.service';

const member = (over: Partial<MemberRecord> = {}): MemberRecord => ({
  id: 'u2', email: 'b@x.com', full_name: 'Bia', oab_number: null, role: 'lawyer', active: true,
  must_change_password: false, locked_until: null, last_login_at: null, created_at: '2026-01-01T00:00:00Z', ...over,
});
const adminMember = member({ id: 'a1', email: 'a@x.com', full_name: 'Ana', role: 'admin' });
const actor: LocalUser = { id: 'a1', office_id: 'o1', email: 'a@x.com', role: 'admin' };

function setup(opts: { members?: MemberRecord[]; activeAdmins?: number; actorUser?: LocalUser } = {}) {
  const members = opts.members ?? [adminMember, member()];
  const repo: MembersRepo = {
    list: vi.fn().mockResolvedValue(members),
    findById: vi.fn().mockImplementation(async (id: string) => members.find((m) => m.id === id) ?? null),
    countActiveAdmins: vi.fn().mockResolvedValue(opts.activeAdmins ?? 2),
    create: vi.fn().mockImplementation(async (i) => member({ id: 'new', email: i.email, full_name: i.full_name, role: i.role, must_change_password: true })),
    update: vi.fn().mockImplementation(async (id: string, patch) => {
      const m = members.find((x) => x.id === id);
      return m ? { ...m, ...patch } : null;
    }),
    setTemporaryPassword: vi.fn().mockResolvedValue(undefined),
    revokeSessions: vi.fn().mockResolvedValue(undefined),
  };
  const audit = vi.fn().mockResolvedValue(undefined);
  return { repo, audit, service: new MembersService(repo, audit, opts.actorUser ?? actor) };
}

describe('MembersService: permissão', () => {
  it('não-admin (conferido no banco) recebe 403 em todas as operações', async () => {
    const lawyer = member({ id: 'l1', role: 'lawyer' });
    const { service, repo } = setup({ members: [lawyer, member()], actorUser: { ...actor, id: 'l1', role: 'lawyer' } });
    const calls = [
      () => service.list(),
      () => service.create({ email: 'n@x.com', full_name: 'Novo', role: 'lawyer', temporary_password: 'Senha12345' }),
      () => service.update('u2', { full_name: 'Outro' }),
      () => service.deactivate('u2'),
      () => service.reactivate('u2'),
      () => service.resetPassword('u2', 'Senha12345'),
    ];
    for (const call of calls) await expect(call()).rejects.toMatchObject({ status: 403 });
    expect(repo.create).not.toHaveBeenCalled();
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('cargo no token ainda "admin", mas rebaixado no banco: 403', async () => {
    const { service } = setup({ members: [member({ id: 'a1', role: 'lawyer' }), member()] });
    await expect(service.list()).rejects.toMatchObject({ status: 403 });
  });

  it('admin desativado no banco (token ainda válido): 403', async () => {
    const { service } = setup({ members: [{ ...adminMember, active: false }, member()] });
    await expect(service.list()).rejects.toMatchObject({ status: 403 });
  });
});

describe('MembersService: criar', () => {
  it('grava só o hash da senha temporária e audita sem a senha', async () => {
    const { service, repo, audit } = setup();
    const r = await service.create({ email: 'n@x.com', full_name: 'Novo', oab_number: null, role: 'assistant', temporary_password: 'Senha12345' });
    const input = (repo.create as ReturnType<typeof vi.fn>).mock.calls[0]![0];
    expect(input.password_hash).not.toContain('Senha12345');
    expect(await verifyPassword('Senha12345', input.password_hash)).toBe(true);
    expect(r.must_change_password).toBe(true);
    expect(JSON.stringify(audit.mock.calls)).not.toContain('Senha12345');
    expect(audit).toHaveBeenCalledWith(expect.objectContaining({ action: 'member.create', entityType: 'member', officeId: 'o1', userId: 'a1' }));
  });
});

describe('MembersService: editar e trocar cargo', () => {
  it('altera nome e cargo de outro membro e audita antes/depois', async () => {
    const { service, repo, audit } = setup();
    const r = await service.update('u2', { full_name: 'Bia Souza', role: 'assistant' });
    expect(repo.update).toHaveBeenCalledWith('u2', { full_name: 'Bia Souza', role: 'assistant' });
    expect(r.role).toBe('assistant');
    expect(audit).toHaveBeenCalledWith(expect.objectContaining({ action: 'member.update', entityId: 'u2' }));
  });

  it('não permite mudar o próprio cargo', async () => {
    const { service } = setup();
    await expect(service.update('a1', { role: 'lawyer' })).rejects.toMatchObject({ status: 422, code: 'cannot_change_own_role' });
  });

  it('permite editar o próprio nome (cargo igual não conta como mudança)', async () => {
    const { service } = setup();
    await expect(service.update('a1', { full_name: 'Ana Maria', role: 'admin' })).resolves.toMatchObject({ full_name: 'Ana Maria' });
  });

  it('não rebaixa o último admin ativo', async () => {
    const other = member({ id: 'a2', role: 'admin' });
    const { service } = setup({ members: [adminMember, other], activeAdmins: 1 });
    await expect(service.update('a2', { role: 'lawyer' })).rejects.toMatchObject({ status: 422, code: 'last_admin' });
  });

  it('rebaixa um admin quando sobra outro', async () => {
    const other = member({ id: 'a2', role: 'admin' });
    const { service } = setup({ members: [adminMember, other], activeAdmins: 2 });
    await expect(service.update('a2', { role: 'lawyer' })).resolves.toMatchObject({ role: 'lawyer' });
  });

  it('404 para membro inexistente (ou de outro escritório)', async () => {
    await expect(setup().service.update('nao-existe', { full_name: 'X Y' })).rejects.toMatchObject({ status: 404 });
  });
});

describe('MembersService: desativar e reativar', () => {
  it('desativa, encerra as sessões e audita', async () => {
    const { service, repo, audit } = setup();
    const r = await service.deactivate('u2');
    expect(r.active).toBe(false);
    expect(repo.revokeSessions).toHaveBeenCalledWith('u2', expect.any(String));
    expect(audit).toHaveBeenCalledWith(expect.objectContaining({ action: 'member.deactivate', entityId: 'u2' }));
  });

  it('ninguém desativa a si mesmo', async () => {
    const { service, repo } = setup();
    await expect(service.deactivate('a1')).rejects.toMatchObject({ status: 422, code: 'cannot_deactivate_self' });
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('não desativa o último admin ativo', async () => {
    const other = member({ id: 'a2', role: 'admin' });
    const { service, repo } = setup({ members: [adminMember, other], activeAdmins: 1 });
    await expect(service.deactivate('a2')).rejects.toMatchObject({ status: 422, code: 'last_admin' });
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('desativa um admin quando sobra outro', async () => {
    const other = member({ id: 'a2', role: 'admin' });
    const { service } = setup({ members: [adminMember, other], activeAdmins: 2 });
    await expect(service.deactivate('a2')).resolves.toMatchObject({ active: false });
  });

  it('reativa um membro desativado', async () => {
    const { service } = setup({ members: [adminMember, member({ active: false })] });
    await expect(service.reactivate('u2')).resolves.toMatchObject({ active: true });
  });
});

describe('MembersService: senha temporária', () => {
  it('define o hash, encerra as sessões e não registra a senha na auditoria', async () => {
    const { service, repo, audit } = setup();
    await service.resetPassword('u2', 'Temporaria123');
    const [id, hash] = (repo.setTemporaryPassword as ReturnType<typeof vi.fn>).mock.calls[0]!;
    expect(id).toBe('u2');
    expect(await verifyPassword('Temporaria123', hash)).toBe(true);
    expect(repo.revokeSessions).toHaveBeenCalledWith('u2', expect.any(String));
    expect(JSON.stringify(audit.mock.calls)).not.toContain('Temporaria123');
  });

  it('o admin não redefine a própria senha por aqui', async () => {
    await expect(setup().service.resetPassword('a1', 'Temporaria123')).rejects.toMatchObject({ status: 422, code: 'cannot_reset_own_password' });
  });

  it('404 para membro inexistente', async () => {
    await expect(setup().service.resetPassword('x', 'Temporaria123')).rejects.toMatchObject({ status: 404 });
  });
});

describe('validadores de membros', () => {
  it('createMemberSchema normaliza e-mail, valida cargo e a política de senha', () => {
    const ok = createMemberSchema.safeParse({ email: '  Ana@X.com ', full_name: 'Ana Lima', role: 'lawyer', temporary_password: 'Senha12345', oab_number: ' ' });
    expect(ok.success && ok.data.email).toBe('ana@x.com');
    expect(ok.success && ok.data.oab_number).toBeNull();
    expect(createMemberSchema.safeParse({ email: 'ana@x.com', full_name: 'Ana', role: 'dono', temporary_password: 'Senha12345' }).success).toBe(false);
    expect(createMemberSchema.safeParse({ email: 'ana@x.com', full_name: 'Ana', role: 'lawyer', temporary_password: 'curta1' }).success).toBe(false);
    expect(createMemberSchema.safeParse({ email: 'sem-arroba', full_name: 'Ana', role: 'lawyer', temporary_password: 'Senha12345' }).success).toBe(false);
  });

  it('updateMemberSchema rejeita vazio e ignora campos desconhecidos (active/office_id)', () => {
    expect(updateMemberSchema.safeParse({}).success).toBe(false);
    const r = updateMemberSchema.safeParse({ full_name: 'Ana Lima', active: false, office_id: 'x' });
    expect(r.success && Object.keys(r.data)).toEqual(['full_name']);
  });

  it('resetPasswordSchema exige a política de senha', () => {
    expect(resetPasswordSchema.safeParse({ temporary_password: 'semnumero' }).success).toBe(false);
    expect(resetPasswordSchema.safeParse({ temporary_password: 'Senha12345' }).success).toBe(true);
  });
});
