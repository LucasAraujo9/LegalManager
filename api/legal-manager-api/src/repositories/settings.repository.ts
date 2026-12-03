import type { SupabaseClient } from '@supabase/supabase-js';
import { toAppError } from '../lib/db-error';
import type { UpdateProfileInput } from '../validators/settings';

export interface ProfileRecord {
  id: string;
  office_id: string;
  full_name: string;
  oab_number: string | null;
  role: 'admin' | 'lawyer' | 'assistant';
}

export interface OfficeRecord {
  id: string;
  name: string;
}

export interface SettingsRepo {
  getProfile(userId: string): Promise<ProfileRecord | null>;
  getOffice(id: string): Promise<OfficeRecord | null>;
  listMembers(): Promise<ProfileRecord[]>;
  updateProfile(userId: string, patch: UpdateProfileInput): Promise<ProfileRecord | null>;
}

const COLUMNS = 'id, office_id, full_name, oab_number, role';

export class SettingsRepository implements SettingsRepo {
  constructor(private readonly sb: SupabaseClient) {}

  async getProfile(userId: string): Promise<ProfileRecord | null> {
    const { data, error } = await this.sb.from('profiles').select(COLUMNS).eq('id', userId).is('deleted_at', null).maybeSingle();
    if (error) throw toAppError(error);
    return data as ProfileRecord | null;
  }

  async getOffice(id: string): Promise<OfficeRecord | null> {
    const { data, error } = await this.sb.from('offices').select('id, name').eq('id', id).is('deleted_at', null).maybeSingle();
    if (error) throw toAppError(error);
    return data as OfficeRecord | null;
  }

  async listMembers(): Promise<ProfileRecord[]> {
    const { data, error } = await this.sb.from('profiles').select(COLUMNS).is('deleted_at', null).order('full_name');
    if (error) throw toAppError(error);
    return (data ?? []) as ProfileRecord[];
  }

  async updateProfile(userId: string, patch: UpdateProfileInput): Promise<ProfileRecord | null> {
    const { data, error } = await this.sb
      .from('profiles').update(patch).eq('id', userId).is('deleted_at', null).select(COLUMNS).maybeSingle();
    if (error) throw toAppError(error);
    return data as ProfileRecord | null;
  }
}
