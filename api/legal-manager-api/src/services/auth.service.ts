import { AppError, unauthorized } from '../lib/errors';
import { ACCESS_TTL_SECONDS, signAccessToken } from '../lib/local-jwt';
import { DUMMY_HASH, hashPassword, verifyPassword } from '../lib/password';
import type { AuthRepo, UserAuthRecord, UserRole } from '../repositories/auth.repository';
import type { ChangePasswordInput } from '../validators/auth';

export const MAX_FAILED_ATTEMPTS = 5;
export const LOCK_MINUTES = 15;
export const REFRESH_TTL_DAYS = 30;

/** Dados do usuário que podem ir ao cliente (nunca inclui hash nem contadores internos). */
export interface PublicUser {
  id: string;
  office_id: string;
  email: string;
  full_name: string;
  oab_number: string | null;
  role: UserRole;
  must_change_password: boolean;
}

export interface Session {
  access_token: string;
  refresh_token: string;
  token_type: 'Bearer';
  expires_in: number;
  user: PublicUser;
}

const toPublic = (u: UserAuthRecord): PublicUser => ({
  id: u.id,
  office_id: u.office_id,
  email: u.email,
  full_name: u.full_name,
  oab_number: u.oab_number,
  role: u.role,
  must_change_password: u.must_change_password,
});

const invalidCredentials = () => new AppError(401, 'invalid_credentials', 'E-mail ou senha inválidos.');

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Login próprio, sessão com refresh token rotativo e troca da própria senha. */
export class AuthService {
  constructor(
    private readonly repo: AuthRepo,
    private readonly jwtSecret: string,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async login(email: string, password: string): Promise<Session> {
    const user = await this.repo.findUserByEmail(email);
    if (!user) {
      await verifyPassword(password, DUMMY_HASH); // gasta o mesmo tempo: não revela se a conta existe
      throw invalidCredentials();
    }
    this.assertNotLocked(user);

    if (!(await verifyPassword(password, user.password_hash))) {
      await this.registerFailure(user);
      throw invalidCredentials();
    }
    if (!user.active) throw new AppError(403, 'account_disabled', 'Usuário desativado. Procure o administrador.');

    await this.repo.markLoginSuccess(user.id, this.now().toISOString());
    return this.issueSession(user);
  }

  async refresh(refreshToken: string): Promise<Session> {
    const stored = await this.repo.findRefreshToken(await sha256Hex(refreshToken));
    if (!stored) throw unauthorized('Sessão inválida. Faça login novamente.');

    const at = this.now().toISOString();
    if (stored.revoked_at) {
      // Token já usado/revogado sendo reapresentado: possível roubo. Encerra todas as sessões.
      await this.repo.revokeAllRefreshTokens(stored.user_id, at);
      throw unauthorized('Sessão inválida. Faça login novamente.');
    }
    if (new Date(stored.expires_at) <= this.now()) throw unauthorized('Sessão expirada. Faça login novamente.');

    const user = await this.repo.findUserById(stored.user_id);
    if (!user || !user.active) {
      await this.repo.revokeAllRefreshTokens(stored.user_id, at);
      throw unauthorized('Sessão inválida. Faça login novamente.');
    }

    await this.repo.revokeRefreshToken(stored.id, at); // rotação: cada refresh token vale uma vez
    return this.issueSession(user);
  }

  /** Idempotente: token desconhecido ou já revogado também resulta em sucesso. */
  async logout(refreshToken: string): Promise<void> {
    const stored = await this.repo.findRefreshToken(await sha256Hex(refreshToken));
    if (stored && !stored.revoked_at) await this.repo.revokeRefreshToken(stored.id, this.now().toISOString());
  }

  async me(userId: string): Promise<PublicUser> {
    const user = await this.repo.findUserById(userId);
    if (!user || !user.active) throw unauthorized('Usuário não encontrado ou desativado.');
    return toPublic(user);
  }

  async changePassword(userId: string, input: ChangePasswordInput): Promise<Session> {
    const user = await this.repo.findUserById(userId);
    if (!user || !user.active) throw unauthorized('Usuário não encontrado ou desativado.');
    this.assertNotLocked(user);

    if (!(await verifyPassword(input.current_password, user.password_hash))) {
      await this.registerFailure(user);
      // 422 (não 401): o frontend desloga em 401, e aqui o token de acesso continua válido.
      throw new AppError(422, 'validation_error', 'Dados inválidos.', [
        { path: 'current_password', message: 'Senha atual incorreta.' },
      ]);
    }

    await this.repo.updatePassword(user.id, await hashPassword(input.new_password));
    await this.repo.revokeAllRefreshTokens(user.id, this.now().toISOString()); // derruba as outras sessões
    return this.issueSession({ ...user, must_change_password: false });
  }

  // ---------- internos ----------

  private assertNotLocked(user: UserAuthRecord): void {
    if (user.locked_until && new Date(user.locked_until) > this.now()) {
      throw new AppError(429, 'account_locked', 'Muitas tentativas incorretas. Tente novamente em alguns minutos.');
    }
  }

  private async registerFailure(user: UserAuthRecord): Promise<void> {
    // Bloqueio já expirado: a contagem recomeça do zero.
    const expired = user.locked_until && new Date(user.locked_until) <= this.now();
    const attempts = (expired ? 0 : user.failed_attempts) + 1;
    if (attempts >= MAX_FAILED_ATTEMPTS) {
      const until = new Date(this.now().getTime() + LOCK_MINUTES * 60_000).toISOString();
      await this.repo.setFailedAttempts(user.id, 0, until);
    } else {
      await this.repo.setFailedAttempts(user.id, attempts, null);
    }
  }

  private async issueSession(user: UserAuthRecord): Promise<Session> {
    const now = this.now();
    const refreshToken = b64url(crypto.getRandomValues(new Uint8Array(32)));
    await this.repo.createRefreshToken({
      userId: user.id,
      tokenHash: await sha256Hex(refreshToken),
      expiresAt: new Date(now.getTime() + REFRESH_TTL_DAYS * 86_400_000).toISOString(),
    });
    const accessToken = await signAccessToken(
      { id: user.id, office_id: user.office_id, email: user.email, role: user.role },
      this.jwtSecret,
      Math.floor(now.getTime() / 1000),
    );
    return {
      access_token: accessToken,
      refresh_token: refreshToken,
      token_type: 'Bearer',
      expires_in: ACCESS_TTL_SECONDS,
      user: toPublic(user),
    };
  }
}
