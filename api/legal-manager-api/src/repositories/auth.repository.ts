import type { SupabaseClient } from '@supabase/supabase-js';
import { toAppError } from '../lib/db-error';

export type UserRole = 'admin' | 'lawyer' | 'assistant';

/** Registro completo (inclui hash e controle de bloqueio). NUNCA devolver direto ao cliente. */
export interface UserAuthRecord {
  id: string;
  office_id: string;
  email: string;
  full_name: string;
  oab_number: string | null;
  role: UserRole;
  password_hash: string;
  active: boolean;
  must_change_password: boolean;
  failed_attempts: number;
  locked_until: string | null;
  deleted_at: string | null;
}

export interface RefreshTokenRecord {
  id: string;
  user_id: string;
  expires_at: string;
  revoked_at: string | null;
}

export interface AuthRepo {
  findUserByEmail(email: string): Promise<UserAuthRecord | null>;
  findUserById(id: string): Promise<UserAuthRecord | null>;
  setFailedAttempts(userId: string, failedAttempts: number, lockedUntil: string | null): Promise<void>;
  markLoginSuccess(userId: string, at: string): Promise<void>;
  updatePassword(userId: string, passwordHash: string): Promise<void>;
  createRefreshToken(input: { userId: string; tokenHash: string; expiresAt: string }): Promise<void>;
  findRefreshToken(tokenHash: string): Promise<RefreshTokenRecord | null>;
  revokeRefreshToken(id: string, at: string): Promise<void>;
  revokeAllRefreshTokens(userId: string, at: string): Promise<void>;
}

const USER_COLUMNS =
  'id, office_id, email, full_name, oab_number, role, password_hash, active, must_change_password, failed_attempts, locked_until, deleted_at';

/** Acesso às tabelas users/refresh_tokens com a chave service_role (somente o módulo de auth). */
export class AuthRepository implements AuthRepo {
  constructor(private readonly sb: SupabaseClient) {}

  async findUserByEmail(email: string): Promise<UserAuthRecord | null> {
    const { data, error } = await this.sb
      .from('users').select(USER_COLUMNS).eq('email', email).is('deleted_at', null).maybeSingle();
    if (error) throw toAppError(error);
    return data as UserAuthRecord | null;
  }

  async findUserById(id: string): Promise<UserAuthRecord | null> {
    const { data, error } = await this.sb
      .from('users').select(USER_COLUMNS).eq('id', id).is('deleted_at', null).maybeSingle();
    if (error) throw toAppError(error);
    return data as UserAuthRecord | null;
  }

  async setFailedAttempts(userId: string, failedAttempts: number, lockedUntil: string | null): Promise<void> {
    const { error } = await this.sb
      .from('users').update({ failed_attempts: failedAttempts, locked_until: lockedUntil }).eq('id', userId);
    if (error) throw toAppError(error);
  }

  async markLoginSuccess(userId: string, at: string): Promise<void> {
    const { error } = await this.sb
      .from('users').update({ failed_attempts: 0, locked_until: null, last_login_at: at }).eq('id', userId);
    if (error) throw toAppError(error);
  }

  async updatePassword(userId: string, passwordHash: string): Promise<void> {
    const { error } = await this.sb
      .from('users')
      .update({ password_hash: passwordHash, must_change_password: false, failed_attempts: 0, locked_until: null })
      .eq('id', userId);
    if (error) throw toAppError(error);
  }

  async createRefreshToken(input: { userId: string; tokenHash: string; expiresAt: string }): Promise<void> {
    const { error } = await this.sb
      .from('refresh_tokens')
      .insert({ user_id: input.userId, token_hash: input.tokenHash, expires_at: input.expiresAt });
    if (error) throw toAppError(error);
  }

  async findRefreshToken(tokenHash: string): Promise<RefreshTokenRecord | null> {
    const { data, error } = await this.sb
      .from('refresh_tokens').select('id, user_id, expires_at, revoked_at').eq('token_hash', tokenHash).maybeSingle();
    if (error) throw toAppError(error);
    return data as RefreshTokenRecord | null;
  }

  async revokeRefreshToken(id: string, at: string): Promise<void> {
    const { error } = await this.sb.from('refresh_tokens').update({ revoked_at: at }).eq('id', id).is('revoked_at', null);
    if (error) throw toAppError(error);
  }

  async revokeAllRefreshTokens(userId: string, at: string): Promise<void> {
    const { error } = await this.sb
      .from('refresh_tokens').update({ revoked_at: at }).eq('user_id', userId).is('revoked_at', null);
    if (error) throw toAppError(error);
  }
}
