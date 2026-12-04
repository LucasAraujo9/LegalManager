import type { SupabaseClient } from '@supabase/supabase-js';
import { toAppError } from '../lib/db-error';

export interface RecentMovementRow {
  id: string;
  description: string;
  movement_date: string;
  source: 'manual' | 'integration';
  case_id: string;
  case_title: string | null;
  case_cnj_number: string | null;
  client_name: string | null;
}

export interface DeadlineRow {
  id: string;
  description: string;
  kind: 'internal' | 'procedural';
  due_date: string;
  case_title: string | null;
  case_cnj_number: string | null;
}

export interface OpenTaskRow {
  id: string;
  title: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'pending' | 'in_progress';
  due_date: string | null;
}

/** Leituras agregadas para o dashboard. Só leitura; o service monta os indicadores. */
export interface DashboardRepo {
  countCases(status?: string): Promise<number>;
  countActiveClients(): Promise<number>;
  countOpenTasks(): Promise<number>;
  /** Prazos pendentes com due_date em [from, to] (limites opcionais, inclusivos; `before` é exclusivo). */
  countPendingDeadlines(range: { from?: string; to?: string; before?: string }): Promise<number>;
  countMovementsSince(isoDate: string): Promise<number>;
  movementDatesSince(isoDate: string): Promise<string[]>;
  caseAreas(): Promise<(string | null)[]>;
  recentMovements(limit: number): Promise<RecentMovementRow[]>;
  attentionDeadlines(toDate: string, limit: number): Promise<DeadlineRow[]>;
  openTasks(limit: number): Promise<OpenTaskRow[]>;
}

/** Teto de linhas lidas para agrupar em memória (escritório único; revisar se crescer muito). */
const ROW_CAP = 5000;

export class DashboardRepository implements DashboardRepo {
  constructor(private readonly sb: SupabaseClient) {}

  async countCases(status?: string): Promise<number> {
    let q = this.sb.from('legal_cases').select('id', { count: 'exact', head: true }).is('deleted_at', null);
    if (status) q = q.eq('status', status);
    return this.count(q);
  }

  countActiveClients(): Promise<number> {
    return this.count(this.sb.from('clients').select('id', { count: 'exact', head: true }).is('deleted_at', null).eq('status', 'active'));
  }

  countOpenTasks(): Promise<number> {
    return this.count(
      this.sb.from('tasks').select('id', { count: 'exact', head: true }).is('deleted_at', null).in('status', ['pending', 'in_progress']),
    );
  }

  countPendingDeadlines(range: { from?: string; to?: string; before?: string }): Promise<number> {
    let q = this.sb.from('deadlines').select('id', { count: 'exact', head: true }).is('deleted_at', null).eq('status', 'pending');
    if (range.from) q = q.gte('due_date', range.from);
    if (range.to) q = q.lte('due_date', range.to);
    if (range.before) q = q.lt('due_date', range.before);
    return this.count(q);
  }

  countMovementsSince(isoDate: string): Promise<number> {
    return this.count(this.sb.from('case_movements').select('id', { count: 'exact', head: true }).is('deleted_at', null).gte('movement_date', isoDate));
  }

  async movementDatesSince(isoDate: string): Promise<string[]> {
    const { data, error } = await this.sb
      .from('case_movements').select('movement_date').is('deleted_at', null).gte('movement_date', isoDate).limit(ROW_CAP);
    if (error) throw toAppError(error);
    return (data ?? []).map((r) => (r as { movement_date: string }).movement_date);
  }

  async caseAreas(): Promise<(string | null)[]> {
    const { data, error } = await this.sb.from('legal_cases').select('legal_area').is('deleted_at', null).limit(ROW_CAP);
    if (error) throw toAppError(error);
    return (data ?? []).map((r) => (r as { legal_area: string | null }).legal_area);
  }

  async recentMovements(limit: number): Promise<RecentMovementRow[]> {
    const { data, error } = await this.sb
      .from('case_movements').select('id, description, movement_date, source, case_id')
      .is('deleted_at', null).order('movement_date', { ascending: false }).limit(limit);
    if (error) throw toAppError(error);
    const rows = (data ?? []) as { id: string; description: string; movement_date: string; source: 'manual' | 'integration'; case_id: string }[];
    const cases = await this.casesInfo(rows.map((r) => r.case_id));
    return rows.map((r) => ({
      ...r,
      case_title: cases.get(r.case_id)?.title ?? null,
      case_cnj_number: cases.get(r.case_id)?.cnj ?? null,
      client_name: cases.get(r.case_id)?.client ?? null,
    }));
  }

  async attentionDeadlines(toDate: string, limit: number): Promise<DeadlineRow[]> {
    const { data, error } = await this.sb
      .from('deadlines').select('id, description, kind, due_date, case_id')
      .is('deleted_at', null).eq('status', 'pending').lte('due_date', toDate).order('due_date', { ascending: true }).limit(limit);
    if (error) throw toAppError(error);
    const rows = (data ?? []) as (Omit<DeadlineRow, 'case_title' | 'case_cnj_number'> & { case_id: string | null })[];
    const cases = await this.casesInfo(rows.map((r) => r.case_id).filter((v): v is string => !!v));
    return rows.map(({ case_id, ...r }) => ({
      ...r,
      case_title: case_id ? cases.get(case_id)?.title ?? null : null,
      case_cnj_number: case_id ? cases.get(case_id)?.cnj ?? null : null,
    }));
  }

  async openTasks(limit: number): Promise<OpenTaskRow[]> {
    const { data, error } = await this.sb
      .from('tasks').select('id, title, priority, status, due_date')
      .is('deleted_at', null).in('status', ['pending', 'in_progress'])
      .order('due_date', { ascending: true, nullsFirst: false }).limit(limit);
    if (error) throw toAppError(error);
    return (data ?? []) as OpenTaskRow[];
  }

  private async count(query: PromiseLike<{ count: number | null; error: { message: string } | null }>): Promise<number> {
    const { count, error } = await query;
    if (error) throw toAppError(error);
    return count ?? 0;
  }

  private async casesInfo(ids: string[]): Promise<Map<string, { title: string; cnj: string | null; client: string | null }>> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return new Map();
    const { data, error } = await this.sb.from('legal_cases').select('id, title, cnj_number, client_id').in('id', unique);
    if (error) throw toAppError(error);
    const cases = (data ?? []) as { id: string; title: string; cnj_number: string | null; client_id: string }[];
    const clientIds = [...new Set(cases.map((c) => c.client_id))];
    const clients = new Map<string, string>();
    if (clientIds.length > 0) {
      const res = await this.sb.from('clients').select('id, name').in('id', clientIds);
      if (res.error) throw toAppError(res.error);
      for (const c of (res.data ?? []) as { id: string; name: string }[]) clients.set(c.id, c.name);
    }
    return new Map(cases.map((c) => [c.id, { title: c.title, cnj: c.cnj_number, client: clients.get(c.client_id) ?? null }]));
  }
}
