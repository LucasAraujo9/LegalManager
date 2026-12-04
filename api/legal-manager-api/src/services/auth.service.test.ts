import { beforeAll, describe, expect, it } from 'vitest';
import { verifyLocalAccessToken } from '../lib/local-jwt';
import { hashPassword } from '../lib/password';
import type { AuthRepo, RefreshTokenRecord, UserAuthRecord } from '../repositories/auth.repository';
import { AuthService, LOCK_MINUTES, MAX_FAILED_ATTEMPTS, sha256Hex } from './auth.service';

const SECRET = 'segredo-de-teste-com-mais-de-32-caracteres!!';
const PASSWORD = 'SenhaCorreta123';
let hash: string;

beforeAll(async () => {
  hash = await hashPassword(PASSWORD);
});

/** Repositório em memória (mesmo contrato do real). */
function fakeRepo(users: UserAuthRecord[]) {
  const tokens: (RefreshTokenRecord & { token_hash: string })[] = [];
  const repo: AuthRepo = {
    findUserByEmail: async (email) => users.find((u) => u.email === email && !u.deleted_at) ?? null,
    findUserById: async (id) => users.find((u) => u.id === id && !u.deleted_at) ?? null,
    setFailedAttempts: async (id, n, until) => {
      const u = users.find((x) => x.id === id)!;
      u.failed_attempts = n;
      u.locked_until = until;
    },
    markLoginSuccess: async (id) => {
      const u = users.find((x) => x.id === id)!;
      u.failed_attempts = 0;
      u.locked_until = null;
    },
    updatePassword: async (id, h) => {
      const u = users.find((x) => x.id === id)!;
      u.password_hash = h;
      u.must_change_password = false;
      u.failed_attempts = 0;
      u.locked_until = null;
    },
    createRefreshToken: async (i) => {
      tokens.push({ id: `t${tokens.length + 1}`, user_id: i.userId, token_hash: i.tokenHash, expires_at: i.expiresAt, revoked_at: null });
    },
    findRefreshToken: async (h) => tokens.find((t) => t.token_hash === h) ?? null,
    revokeRefreshToken: async (id, at) => {
      const t = tokens.find((x) => x.id === id);
      if (t && !t.revoked_at) t.revoked_at = at;
    },
    revokeAllRefreshTokens: async (uid, at) => {
      tokens.filter((t) => t.user_id === uid && !t.revoked_at).forEach((t) => (t.revoked_at = at));
    },
  };
  return { repo, tokens, users };
}

const user = (over: Partial<UserAuthRecord> = {}): UserAuthRecord => ({
  id: 'u1', office_id: 'o1', email: 'ana@exemplo.com', full_name: 'Ana', oab_number: null, role: 'admin',
  password_hash: hash, active: true, must_change_password: false, failed_attempts: 0, locked_until: null, deleted_at: null,
  ...over,
});

function setup(over: Partial<UserAuthRecord> = {}, clock = { t: Date.now() }) {
  const f = fakeRepo([user(over)]);
  const service = new AuthService(f.repo, SECRET, () => new Date(clock.t));
  return { ...f, service, clock };
}

describe('AuthService.login', () => {
  it('emite access token próprio, refresh token e dados públicos (sem hash)', async () => {
    const { service, tokens } = setup();
    const s = await service.login('ana@exemplo.com', PASSWORD);

    expect(s.token_type).toBe('Bearer');
    expect(s.expires_in).toBe(900);
    expect(s.user).toEqual({
      id: 'u1', office_id: 'o1', email: 'ana@exemplo.com', full_name: 'Ana', oab_number: null, role: 'admin', must_change_password: false,
    });
    expect(JSON.stringify(s)).not.toContain('pbkdf2');
    expect(await verifyLocalAccessToken(s.access_token, SECRET)).toMatchObject({ id: 'u1', office_id: 'o1', role: 'admin' });
    // só o hash do refresh token é guardado
    expect(tokens).toHaveLength(1);
    expect(tokens[0]!.token_hash).toBe(await sha256Hex(s.refresh_token));
    expect(tokens[0]!.token_hash).not.toBe(s.refresh_token);
  });

  it('mesma mensagem para e-mail inexistente e senha errada', async () => {
    const { service } = setup();
    const a = await service.login('nao@existe.com', PASSWORD).catch((e) => e);
    const b = await service.login('ana@exemplo.com', 'errada12345').catch((e) => e);
    expect(a).toMatchObject({ status: 401, code: 'invalid_credentials' });
    expect(b).toMatchObject({ status: 401, code: 'invalid_credentials' });
    expect(a.message).toBe(b.message);
  });

  it('bloqueia a conta após tentativas erradas e libera depois do prazo', async () => {
    const { service, users, clock } = setup();
    for (let i = 0; i < MAX_FAILED_ATTEMPTS; i++) {
      await expect(service.login('ana@exemplo.com', 'errada12345')).rejects.toMatchObject({ status: 401 });
    }
    expect(users[0]!.locked_until).not.toBeNull();
    // mesmo com a senha certa, está bloqueada
    await expect(service.login('ana@exemplo.com', PASSWORD)).rejects.toMatchObject({ status: 429, code: 'account_locked' });
    // passado o prazo, volta a funcionar
    clock.t += (LOCK_MINUTES + 1) * 60_000;
    await expect(service.login('ana@exemplo.com', PASSWORD)).resolves.toBeDefined();
    expect(users[0]!.failed_attempts).toBe(0);
  });

  it('acerto zera o contador de falhas', async () => {
    const { service, users } = setup();
    await service.login('ana@exemplo.com', 'errada12345').catch(() => undefined);
    expect(users[0]!.failed_attempts).toBe(1);
    await service.login('ana@exemplo.com', PASSWORD);
    expect(users[0]!.failed_attempts).toBe(0);
  });

  it('usuário desativado com senha correta recebe 403; sem sessão criada', async () => {
    const { service, tokens } = setup({ active: false });
    await expect(service.login('ana@exemplo.com', PASSWORD)).rejects.toMatchObject({ status: 403, code: 'account_disabled' });
    expect(tokens).toHaveLength(0);
  });

  it('usuário desativado com senha errada recebe o 401 genérico (não revela o estado)', async () => {
    const { service } = setup({ active: false });
    await expect(service.login('ana@exemplo.com', 'errada12345')).rejects.toMatchObject({ status: 401, code: 'invalid_credentials' });
  });
});

describe('AuthService.refresh / logout', () => {
  it('rotaciona: o refresh token antigo deixa de valer', async () => {
    const { service, tokens } = setup();
    const s1 = await service.login('ana@exemplo.com', PASSWORD);
    const s2 = await service.refresh(s1.refresh_token);

    expect(s2.refresh_token).not.toBe(s1.refresh_token);
    expect(tokens.filter((t) => !t.revoked_at)).toHaveLength(1);
    await expect(service.refresh(s2.refresh_token)).resolves.toBeDefined();
  });

  it('reuso de token revogado derruba todas as sessões do usuário', async () => {
    const { service, tokens } = setup();
    const s1 = await service.login('ana@exemplo.com', PASSWORD);
    const s2 = await service.refresh(s1.refresh_token);

    await expect(service.refresh(s1.refresh_token)).rejects.toMatchObject({ status: 401 });
    expect(tokens.every((t) => t.revoked_at)).toBe(true);
    await expect(service.refresh(s2.refresh_token)).rejects.toMatchObject({ status: 401 });
  });

  it('rejeita token desconhecido e token expirado', async () => {
    const { service, clock } = setup();
    await expect(service.refresh('x'.repeat(43))).rejects.toMatchObject({ status: 401 });
    const s = await service.login('ana@exemplo.com', PASSWORD);
    clock.t += 31 * 86_400_000;
    await expect(service.refresh(s.refresh_token)).rejects.toMatchObject({ status: 401 });
  });

  it('refresh falha e encerra sessões se o usuário foi desativado', async () => {
    const { service, users, tokens } = setup();
    const s = await service.login('ana@exemplo.com', PASSWORD);
    users[0]!.active = false;
    await expect(service.refresh(s.refresh_token)).rejects.toMatchObject({ status: 401 });
    expect(tokens.every((t) => t.revoked_at)).toBe(true);
  });

  it('logout revoga o token e é idempotente', async () => {
    const { service } = setup();
    const s = await service.login('ana@exemplo.com', PASSWORD);
    await service.logout(s.refresh_token);
    await expect(service.logout(s.refresh_token)).resolves.toBeUndefined();
    await expect(service.logout('desconhecido'.padEnd(30, 'x'))).resolves.toBeUndefined();
    await expect(service.refresh(s.refresh_token)).rejects.toMatchObject({ status: 401 });
  });
});

describe('AuthService.me / changePassword', () => {
  it('me devolve dados públicos; falha se desativado', async () => {
    const { service, users } = setup();
    expect((await service.me('u1')).email).toBe('ana@exemplo.com');
    users[0]!.active = false;
    await expect(service.me('u1')).rejects.toMatchObject({ status: 401 });
  });

  it('troca a senha: novo login só com a nova, sessões antigas caem, devolve nova sessão', async () => {
    const { service } = setup({ must_change_password: true });
    const old = await service.login('ana@exemplo.com', PASSWORD);
    expect(old.user.must_change_password).toBe(true);

    const s = await service.changePassword('u1', { current_password: PASSWORD, new_password: 'NovaSenha456!' });
    expect(s.user.must_change_password).toBe(false);
    await expect(service.login('ana@exemplo.com', PASSWORD)).rejects.toMatchObject({ status: 401 });
    await expect(service.login('ana@exemplo.com', 'NovaSenha456!')).resolves.toBeDefined();
    // A nova sessão funciona; só depois a antiga é testada (reapresentar token revogado derruba tudo).
    await expect(service.refresh(s.refresh_token)).resolves.toBeDefined();
    await expect(service.refresh(old.refresh_token)).rejects.toMatchObject({ status: 401 });
  });

  it('senha atual errada devolve 422 (não 401) e conta como tentativa falha', async () => {
    const { service, users } = setup();
    const err = await service.changePassword('u1', { current_password: 'errada12345', new_password: 'NovaSenha456!' }).catch((e) => e);
    expect(err).toMatchObject({ status: 422, code: 'validation_error' });
    expect(users[0]!.failed_attempts).toBe(1);
  });
});
