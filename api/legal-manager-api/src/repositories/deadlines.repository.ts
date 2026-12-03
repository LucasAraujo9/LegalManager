import type { SupabaseClient } from '@supabase/supabase-js';
import { addDays } from '../lib/dates';
import { toAppError } from '../lib/db-error';
import type { CreateDeadlineInput, ListDeadlinesQuery, UpdateDeadlineInput } from '../validators/deadlines';
import type { Page } from './clients.repository';

export interface DeadlineRecord {
  id: string;
  office_id: string;
  kind: 'internal' | 'procedural';
  description: string;
  due_date: string;
  case_id: string | null;
  assignee_id: string | null;
  status: 'pending' | 'done';
  completed_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  // preenchidos nas consultas
  assignee_name?: string | null;
  case_title?: string | null;
  case_cnj_number?: string | null;
}

/** Dados que o service calcula (não vêm do cliente da API). */
export type DeadlineWrite = (CreateDeadlineInput | UpdateDeadlineInput) & { completed_at?: string | null };

export interface DeadlinesRepo {
  list(q: ListDeadlinesQuery, today: string): Promise<Page<DeadlineRecord>>;
  get(id: string): Promise<DeadlineRecord | null>;
  create(input: DeadlineWrite): Promise<DeadlineRecord>;
  update(id: string, patch: DeadlineWrite): Promise<DeadlineRecord | null>;
  softDelete(id: string): Promise<boolean>;
  caseExists(id: string): Promise<boolean>;
  profileExists(id: string): Promise<boolean>;
}

const safeTerm = (s: string) => s.replace(/[,()%*\\"']/g, ' ').trim();

export class DeadlinesRepository implements DeadlinesRepo {
  constructor(private readonly sb: SupabaseClient) {}

  async list(q: ListDeadlinesQuery, today: string): Promise<Page<DeadlineRecord>> {
    const from = (q.page - 1) * q.pageSize;
    let query = this.sb.from('deadlines').select('*', { count: 'exact' }).is('deleted_at', null);

    switch (q.view) {
      case 'overdue': query = query.eq('status', 'pending').lt('due_date', today); break;
      case 'upcoming': query = query.eq('status', 'pending').gte('due_date', today).lte('due_date', addDays(today, q.days)); break;
      case 'pending': query = query.eq('status', 'pending'); break;
      case 'done': query = query.eq('status', 'done'); break;
    }
    if (q.kind) query = query.eq('kind', q.kind);
    if (q.case_id) query = query.eq('case_id', q.case_id);
    if (q.assignee_id) query = query.eq('assignee_id', q.assignee_id);
    const term = q.search ? safeTerm(q.search) : '';
    if (term) query = query.ilike('description', `%${term}%`);

    // Cumpridos: mais recentes primeiro. Demais: o que vence antes aparece antes.
    query = query.order('due_date', { ascending: q.view !== 'done' }).order('created_at', { ascending: false }).range(from, from + q.pageSize - 1);

    const { data, count, error } = await query;
    if (error) throw toAppError(error);
    return { items: await this.withNames((data ?? []) as DeadlineRecord[]), total: count ?? 0, page: q.page, pageSize: q.pageSize };
  }

  async get(id: string): Promise<DeadlineRecord | null> {
    const { data, error } = await this.sb.from('deadlines').select('*').eq('id', id).is('deleted_at', null).maybeSingle();
    if (error) throw toAppError(error);
    return data ? ((await this.withNames([data as DeadlineRecord]))[0] ?? null) : null;
  }

  async create(input: DeadlineWrite): Promise<DeadlineRecord> {
    const { data, error } = await this.sb.from('deadlines').insert(input).select().single();
    if (error) throw toAppError(error);
    return data as DeadlineRecord;
  }

  async update(id: string, patch: DeadlineWrite): Promise<DeadlineRecord | null> {
    const { data, error } = await this.sb.from('deadlines').update(patch).eq('id', id).is('deleted_at', null).select().maybeSingle();
    if (error) throw toAppError(error);
    return data as DeadlineRecord | null;
  }

  async softDelete(id: string): Promise<boolean> {
    const { data, error } = await this.sb
      .from('deadlines').update({ deleted_at: new Date().toISOString() }).eq('id', id).is('deleted_at', null).select('id');
    if (error) throw toAppError(error);
    return (data?.length ?? 0) > 0;
  }

  async caseExists(id: string): Promise<boolean> {
    const { data, error } = await this.sb.from('legal_cases').select('id').eq('id', id).is('deleted_at', null).maybeSingle();
    if (error) throw toAppError(error);
    return data !== null;
  }

  async profileExists(id: string): Promise<boolean> {
    const { data, error } = await this.sb.from('profiles').select('id').eq('id', id).is('deleted_at', null).maybeSingle();
    if (error) throw toAppError(error);
    return data !== null;
  }

  private async withNames(rows: DeadlineRecord[]): Promise<DeadlineRecord[]> {
    const caseIds = [...new Set(rows.map((r) => r.case_id).filter((v): v is string => !!v))];
    const personIds = [...new Set(rows.map((r) => r.assignee_id).filter((v): v is string => !!v))];

    const [cases, people] = await Promise.all([
      caseIds.length ? this.sb.from('legal_cases').select('id, title, cnj_number').in('id', caseIds) : Promise.resolve({ data: [], error: null }),
      personIds.length ? this.sb.from('profiles').select('id, full_name').in('id', personIds) : Promise.resolve({ data: [], error: null }),
    ]);
    if (cases.error) throw toAppError(cases.error);
    if (people.error) throw toAppError(people.error);

    const caseMap = new Map((cases.data ?? []).map((c: { id: string; title: string; cnj_number: string | null }) => [c.id, c]));
    const personMap = new Map((people.data ?? []).map((p: { id: string; full_name: string }) => [p.id, p.full_name]));
    return rows.map((r) => ({
      ...r,
      case_title: r.case_id ? caseMap.get(r.case_id)?.title ?? null : null,
      case_cnj_number: r.case_id ? caseMap.get(r.case_id)?.cnj_number ?? null : null,
      assignee_name: r.assignee_id ? personMap.get(r.assignee_id) ?? null : null,
    }));
  }
}
