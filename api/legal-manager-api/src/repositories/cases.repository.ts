import type { SupabaseClient } from '@supabase/supabase-js';
import { toAppError } from '../lib/db-error';
import type { CreateCaseInput, ListCasesQuery, UpdateCaseInput } from '../validators/cases';
import type { Page } from './clients.repository';

export interface CaseRecord {
  id: string;
  office_id: string;
  client_id: string;
  client_name?: string | null; // preenchido nas listagens/consultas
  cnj_number: string | null;
  title: string;
  court: string | null;
  instance: string | null;
  court_division: string | null;
  district: string | null;
  legal_area: string | null;
  case_class: string | null;
  subject: string | null;
  opposing_party: string | null;
  responsible_id: string | null;
  distribution_date: string | null;
  status: 'active' | 'suspended' | 'closed' | 'archived';
  notes: string | null;
  created_at: string;
  updated_at: string;
}

/** Contrato usado pelo service (permite testar sem banco). */
export interface CasesRepo {
  list(q: ListCasesQuery): Promise<Page<CaseRecord>>;
  get(id: string): Promise<CaseRecord | null>;
  create(input: CreateCaseInput): Promise<CaseRecord>;
  update(id: string, patch: UpdateCaseInput): Promise<CaseRecord | null>;
  softDelete(id: string): Promise<boolean>;
  clientExists(id: string): Promise<boolean>;
  profileExists(id: string): Promise<boolean>;
}

const safeTerm = (s: string) => s.replace(/[,()%*\\"']/g, ' ').trim();
const CONFLICT = 'Já existe um processo com este número CNJ.';

export class CasesRepository implements CasesRepo {
  constructor(private readonly sb: SupabaseClient) {}

  async list(q: ListCasesQuery): Promise<Page<CaseRecord>> {
    const from = (q.page - 1) * q.pageSize;
    let query = this.sb
      .from('legal_cases')
      .select('*', { count: 'exact' })
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .range(from, from + q.pageSize - 1);

    if (q.status) query = query.eq('status', q.status);
    if (q.client_id) query = query.eq('client_id', q.client_id);
    const term = q.search ? safeTerm(q.search) : '';
    if (term) query = query.or(`title.ilike.%${term}%,cnj_number.ilike.%${term}%,opposing_party.ilike.%${term}%`);

    const { data, count, error } = await query;
    if (error) throw toAppError(error);
    const items = await this.withClientNames((data ?? []) as CaseRecord[]);
    return { items, total: count ?? 0, page: q.page, pageSize: q.pageSize };
  }

  async get(id: string): Promise<CaseRecord | null> {
    const { data, error } = await this.sb.from('legal_cases').select('*').eq('id', id).is('deleted_at', null).maybeSingle();
    if (error) throw toAppError(error);
    if (!data) return null;
    return (await this.withClientNames([data as CaseRecord]))[0] ?? null;
  }

  async create(input: CreateCaseInput): Promise<CaseRecord> {
    const { data, error } = await this.sb.from('legal_cases').insert(input).select().single();
    if (error) throw toAppError(error, CONFLICT);
    return data as CaseRecord;
  }

  async update(id: string, patch: UpdateCaseInput): Promise<CaseRecord | null> {
    const { data, error } = await this.sb
      .from('legal_cases').update(patch).eq('id', id).is('deleted_at', null).select().maybeSingle();
    if (error) throw toAppError(error, CONFLICT);
    return data as CaseRecord | null;
  }

  async softDelete(id: string): Promise<boolean> {
    const { data, error } = await this.sb
      .from('legal_cases').update({ deleted_at: new Date().toISOString() }).eq('id', id).is('deleted_at', null).select('id');
    if (error) throw toAppError(error);
    return (data?.length ?? 0) > 0;
  }

  async clientExists(id: string): Promise<boolean> {
    const { data, error } = await this.sb.from('clients').select('id').eq('id', id).is('deleted_at', null).maybeSingle();
    if (error) throw toAppError(error);
    return data !== null;
  }

  /** Via RLS: só enxerga perfis do próprio escritório. */
  async profileExists(id: string): Promise<boolean> {
    const { data, error } = await this.sb.from('profiles').select('id').eq('id', id).is('deleted_at', null).maybeSingle();
    if (error) throw toAppError(error);
    return data !== null;
  }

  private async withClientNames(rows: CaseRecord[]): Promise<CaseRecord[]> {
    const ids = [...new Set(rows.map((r) => r.client_id))];
    if (ids.length === 0) return rows;
    const { data, error } = await this.sb.from('clients').select('id, name').in('id', ids);
    if (error) throw toAppError(error);
    const names = new Map((data ?? []).map((c: { id: string; name: string }) => [c.id, c.name]));
    return rows.map((r) => ({ ...r, client_name: names.get(r.client_id) ?? null }));
  }
}
