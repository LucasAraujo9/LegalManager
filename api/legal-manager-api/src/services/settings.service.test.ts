import { describe, expect, it, vi } from 'vitest';
import type { ProfileRecord, SettingsRepo } from '../repositories/settings.repository';
import { updateProfileSchema } from '../validators/settings';
import { SettingsService } from './settings.service';

const profile = (over: Partial<ProfileRecord> = {}): ProfileRecord => ({
  id: 'u1', office_id: 'o1', full_name: 'Ana', oab_number: null, role: 'admin', ...over,
});
const user = { id: 'u1', email: 'a@b.com', role: 'authenticated' };

function setup(opts: { profile?: ProfileRecord | null; office?: { id: string; name: string } | null } = {}) {
  const { profile: p = profile(), office = { id: 'o1', name: 'Escritório de Ana' } } = opts;
  const repo: SettingsRepo = {
    getProfile: vi.fn().mockResolvedValue(p),
    getOffice: vi.fn().mockResolvedValue(office),
    listMembers: vi.fn().mockResolvedValue([profile()]),
    updateProfile: vi.fn().mockImplementation(async (_id, patch) => ({ ...profile(), ...patch })),
  };
  const audit = vi.fn().mockResolvedValue(undefined);
  return { repo, audit, service: new SettingsService(repo, audit, user) };
}

describe('SettingsService', () => {
  it('get devolve usuário, perfil, escritório e membros', async () => {
    const data = await setup().service.get();
    expect(data.office.name).toBe('Escritório de Ana');
    expect(data.members).toHaveLength(1);
    expect(data.user).toEqual({ id: 'u1', email: 'a@b.com' });
  });

  it('get falha com 404 sem perfil e 403 sem escritório', async () => {
    await expect(setup({ profile: null }).service.get()).rejects.toMatchObject({ status: 404 });
    await expect(setup({ office: null }).service.get()).rejects.toMatchObject({ status: 403 });
  });

  it('updateProfile atualiza e audita antes/depois', async () => {
    const { service, repo, audit } = setup();
    const r = await service.updateProfile({ full_name: 'Ana Souza', oab_number: 'SP 123456' });
    expect(repo.updateProfile).toHaveBeenCalledWith('u1', { full_name: 'Ana Souza', oab_number: 'SP 123456' });
    expect(r.full_name).toBe('Ana Souza');
    expect(audit).toHaveBeenCalledWith(expect.objectContaining({ action: 'profile.update', entityId: 'u1' }));
  });

  it('updateProfile 404 quando o perfil não existe', async () => {
    await expect(setup({ profile: null }).service.updateProfile({ full_name: 'X Y' })).rejects.toMatchObject({ status: 404 });
  });
});

describe('updateProfileSchema', () => {
  it('rejeita vazio e nome curto; OAB vazia vira null', () => {
    expect(updateProfileSchema.safeParse({}).success).toBe(false);
    expect(updateProfileSchema.safeParse({ full_name: 'A' }).success).toBe(false);
    const ok = updateProfileSchema.safeParse({ oab_number: '  ' });
    expect(ok.success && ok.data.oab_number).toBeNull();
  });
});
