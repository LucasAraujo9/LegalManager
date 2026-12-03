import type { SupabaseClient } from '@supabase/supabase-js';
import { toAppError } from '../lib/db-error';
import type { CreateTaskInput, ListTasksQuery, UpdateTaskInput } from '../validators/tasks';
import type { Page } from './clients.repository';

export interface TaskRecord {
  id: string;
  office_id: string;
  title: string;
  description: string | null;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'pending' | 'in_progress' | 'completed' | 'cancelled';
  assignee_id: string | null;
  client_id: string | null;
  case_id: string | null;
  start_date: string | null;
  due_date: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  // preenchidos nas consultas
  assignee_name?: string | null;
  client_name?: string | null;
  case_title?: string | null;
}

/** Dados que o service calcula (não vêm do cliente da API). */
export type TaskWrite = (CreateTaskInput | UpdateTaskInput) & { completed_at?: string | null };

export interface TasksRepo {
  list(q: ListTasksQuery): Promise<Page<TaskRecord>>;
  get(id: string): Promise<TaskRecord | null>;
  create(input: TaskWrite): Promise<TaskRecord>;
  update(id: string, patch: TaskWrite): Promise<TaskRecord | null>;
  softDelete(id: string): Promise<boolean>;
  clientExists(id: string): Promise<boolean>;
  getCase(id: string): Promise<{ id: string; client_id: string } | null>;
  profileExists(id: string): Promise<boolean>;
}

const safeTerm = (s: string) => s.replace(/[,()%*\\"']/g, ' ').trim();

export class TasksRepository implements TasksRepo {
  constructor(private readonly sb: SupabaseClient) {}

  async list(q: ListTasksQuery): Promise<Page<TaskRecord>> {
    const from = (q.page - 1) * q.pageSize;
    let query = this.sb
      .from('tasks')
      .select('*', { count: 'exact' })
      .is('deleted_at', null)
      .order('due_date', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: false })
      .range(from, from + q.pageSize - 1);

    if (q.status === 'open') query = query.in('status', ['pending', 'in_progress']);
    else if (q.status) query = query.eq('status', q.status);
    if (q.priority) query = query.eq('priority', q.priority);
    if (q.assignee_id) query = query.eq('assignee_id', q.assignee_id);
    if (q.client_id) query = query.eq('client_id', q.client_id);
    if (q.case_id) query = query.eq('case_id', q.case_id);
    const term = q.search ? safeTerm(q.search) : '';
    if (term) query = query.ilike('title', `%${term}%`);

    const { data, count, error } = await query;
    if (error) throw toAppError(error);
    return { items: await this.withNames((data ?? []) as TaskRecord[]), total: count ?? 0, page: q.page, pageSize: q.pageSize };
  }

  async get(id: string): Promise<TaskRecord | null> {
    const { data, error } = await this.sb.from('tasks').select('*').eq('id', id).is('deleted_at', null).maybeSingle();
    if (error) throw toAppError(error);
    return data ? ((await this.withNames([data as TaskRecord]))[0] ?? null) : null;
  }

  async create(input: TaskWrite): Promise<TaskRecord> {
    const { data, error } = await this.sb.from('tasks').insert(input).select().single();
    if (error) throw toAppError(error);
    return data as TaskRecord;
  }

  async update(id: string, patch: TaskWrite): Promise<TaskRecord | null> {
    const { data, error } = await this.sb.from('tasks').update(patch).eq('id', id).is('deleted_at', null).select().maybeSingle();
    if (error) throw toAppError(error);
    return data as TaskRecord | null;
  }

  async softDelete(id: string): Promise<boolean> {
    const { data, error } = await this.sb
      .from('tasks').update({ deleted_at: new Date().toISOString() }).eq('id', id).is('deleted_at', null).select('id');
    if (error) throw toAppError(error);
    return (data?.length ?? 0) > 0;
  }

  async clientExists(id: string): Promise<boolean> {
    const { data, error } = await this.sb.from('clients').select('id').eq('id', id).is('deleted_at', null).maybeSingle();
    if (error) throw toAppError(error);
    return data !== null;
  }

  async getCase(id: string): Promise<{ id: string; client_id: string } | null> {
    const { data, error } = await this.sb.from('legal_cases').select('id, client_id').eq('id', id).is('deleted_at', null).maybeSingle();
    if (error) throw toAppError(error);
    return data as { id: string; client_id: string } | null;
  }

  async profileExists(id: string): Promise<boolean> {
    const { data, error } = await this.sb.from('profiles').select('id').eq('id', id).is('deleted_at', null).maybeSingle();
    if (error) throw toAppError(error);
    return data !== null;
  }

  /** Anexa nomes legíveis (responsável, cliente, processo) com uma consulta por tabela. */
  private async withNames(rows: TaskRecord[]): Promise<TaskRecord[]> {
    const ids = (key: 'assignee_id' | 'client_id' | 'case_id') => [...new Set(rows.map((r) => r[key]).filter((v): v is string => !!v))];
    const lookup = async (table: string, column: string, keys: string[]) => {
      if (keys.length === 0) return new Map<string, string>();
      const { data, error } = await this.sb.from(table).select(`id, ${column}`).in('id', keys);
      if (error) throw toAppError(error);
      return new Map((data ?? []).map((r) => { const row = r as unknown as Record<string, string>; return [row['id'] as string, row[column] as string]; }));
    };
    const [people, clients, cases] = await Promise.all([
      lookup('profiles', 'full_name', ids('assignee_id')),
      lookup('clients', 'name', ids('client_id')),
      lookup('legal_cases', 'title', ids('case_id')),
    ]);
    return rows.map((r) => ({
      ...r,
      assignee_name: r.assignee_id ? people.get(r.assignee_id) ?? null : null,
      client_name: r.client_id ? clients.get(r.client_id) ?? null : null,
      case_title: r.case_id ? cases.get(r.case_id) ?? null : null,
    }));
  }
}
