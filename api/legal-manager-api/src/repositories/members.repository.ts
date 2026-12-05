import { toAppError } from '../lib/db-error';
import type { OfficeScope } from '../lib/office-scope';
import type { UserRole } from './auth.repository';

/** Membro como o admin enxerga. Nunca inclui password_hash. */
export interface MemberRecord {
  id: string;
  email: string;
  full_name: string;
  oab_number: string | null;
  role: UserRole;
  active: boolean;
  must_change_password: boolean;
  locked_until: string | null;
  last_login_at: string | null;
  created_at: string;
}

export interface NewMember {
  email: string;
  full_name: string;
  oab_number: string | null;
  role: UserRole;
  password_hash: string;
}

export interface MemberPatch {
  full_name?: string;
  oab_number?: string | null;
  role?: UserRole;
  active?: boolean;
}

export interface MembersRepo {
  list(): Promise<MemberRecord[]>;
  findById(id: string): Promise<MemberRecord | null>;
  countActiveAdmins(): Promise<number>;
  create(input: NewMember): Promise<MemberRecord>;
  update(id: string, patch: MemberPatch): Promise<MemberRecord | null>;
  setTemporaryPassword(id: string, passwordHash: string): Promise<void>;
  revokeSessions(id: string, at: string): Promise<void>;
}

const COLUMNS = 'id, email, full_name, oab_number, role, active, must_change_password, locked_until, last_login_at, created_at';

/** Gestão de membros do escritório (tabela users), sempre escopada ao escritório do admin. */
export class MembersRepository implements MembersRepo {
  constructor(private readonly sb: OfficeScope) {}

  async list(): Promise<MemberRecord[]> {
    const { data, error } = await this.sb.from('users').select(COLUMNS).is('deleted_at', null).order('full_name');
    if (error) throw toAppError(error);
    return (data ?? []) as unknown as MemberRecord[];
  }

  async findById(id: string): Promise<MemberRecord | null> {
    const { data, error } = await this.sb.from('users').select(COLUMNS).eq('id', id).is('deleted_at', null).maybeSingle();
    if (error) throw toAppError(error);
    return data as unknown as MemberRecord | null;
  }

  async countActiveAdmins(): Promise<number> {
    const { count, error } = await this.sb
      .from('users').select('id', { count: 'exact', head: true }).eq('role', 'admin').eq('active', true).is('deleted_at', null);
    if (error) throw toAppError(error);
    return count ?? 0;
  }

  async create(input: NewMember): Promise<MemberRecord> {
    const { data, error } = await this.sb
      .from('users')
      .insert({ ...input, active: true, must_change_password: true })
      .select(COLUMNS)
      .single();
    if (error) throw toAppError(error, 'Já existe um usuário com este e-mail.');
    return data as unknown as MemberRecord;
  }

  async update(id: string, patch: MemberPatch): Promise<MemberRecord | null> {
    const { data, error } = await this.sb
      .from('users').update(patch).eq('id', id).is('deleted_at', null).select(COLUMNS).maybeSingle();
    if (error) throw toAppError(error);
    return data as unknown as MemberRecord | null;
  }

  async setTemporaryPassword(id: string, passwordHash: string): Promise<void> {
    const { error } = await this.sb
      .from('users')
      .update({ password_hash: passwordHash, must_change_password: true, failed_attempts: 0, locked_until: null })
      .eq('id', id)
      .is('deleted_at', null);
    if (error) throw toAppError(error);
  }

  async revokeSessions(id: string, at: string): Promise<void> {
    try {
      await this.sb.revokeUserSessions(id, at);
    } catch (e) {
      throw toAppError(e as { code?: string });
    }
  }
}
