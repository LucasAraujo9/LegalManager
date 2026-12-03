import type { SupabaseClient } from '@supabase/supabase-js';
import { toAppError } from '../lib/db-error';
import type { CreateMovementInput, ListMovementsQuery, UpdateMovementInput } from '../validators/movements';
import type { Page } from './clients.repository';

export interface MovementRecord {
  id: string;
  office_id: string;
  case_id: string;
  movement_date: string;
  description: string;
  source: 'manual' | 'integration';
  provider: string | null;
  external_id: string | null;
  created_at: string;
}

/** Contrato usado pelo service (permite testar sem banco). */
export interface MovementsRepo {
  caseExists(caseId: string): Promise<boolean>;
  list(caseId: string, q: ListMovementsQuery): Promise<Page<MovementRecord>>;
  get(caseId: string, id: string): Promise<MovementRecord | null>;
  create(caseId: string, input: CreateMovementInput): Promise<MovementRecord>;
  update(caseId: string, id: string, patch: UpdateMovementInput): Promise<MovementRecord | null>;
  softDelete(caseId: string, id: string): Promise<boolean>;
}

const DUPLICATE = 'Já existe uma movimentação com esta data e descrição neste processo.';

export class MovementsRepository implements MovementsRepo {
  constructor(private readonly sb: SupabaseClient) {}

  async caseExists(caseId: string): Promise<boolean> {
    const { data, error } = await this.sb.from('legal_cases').select('id').eq('id', caseId).is('deleted_at', null).maybeSingle();
    if (error) throw toAppError(error);
    return data !== null;
  }

  async list(caseId: string, q: ListMovementsQuery): Promise<Page<MovementRecord>> {
    const from = (q.page - 1) * q.pageSize;
    const { data, count, error } = await this.sb
      .from('case_movements')
      .select('*', { count: 'exact' })
      .eq('case_id', caseId)
      .is('deleted_at', null)
      .order('movement_date', { ascending: false })
      .order('created_at', { ascending: false })
      .range(from, from + q.pageSize - 1);
    if (error) throw toAppError(error);
    return { items: (data ?? []) as MovementRecord[], total: count ?? 0, page: q.page, pageSize: q.pageSize };
  }

  async get(caseId: string, id: string): Promise<MovementRecord | null> {
    const { data, error } = await this.sb
      .from('case_movements').select('*').eq('id', id).eq('case_id', caseId).is('deleted_at', null).maybeSingle();
    if (error) throw toAppError(error);
    return data as MovementRecord | null;
  }

  async create(caseId: string, input: CreateMovementInput): Promise<MovementRecord> {
    // source = 'manual' é o default do banco; integrações (futuras) usarão outro caminho.
    const { data, error } = await this.sb.from('case_movements').insert({ ...input, case_id: caseId }).select().single();
    if (error) throw toAppError(error, DUPLICATE);
    return data as MovementRecord;
  }

  async update(caseId: string, id: string, patch: UpdateMovementInput): Promise<MovementRecord | null> {
    const { data, error } = await this.sb
      .from('case_movements').update(patch).eq('id', id).eq('case_id', caseId).is('deleted_at', null).select().maybeSingle();
    if (error) throw toAppError(error, DUPLICATE);
    return data as MovementRecord | null;
  }

  async softDelete(caseId: string, id: string): Promise<boolean> {
    const { data, error } = await this.sb
      .from('case_movements').update({ deleted_at: new Date().toISOString() })
      .eq('id', id).eq('case_id', caseId).is('deleted_at', null).select('id');
    if (error) throw toAppError(error);
    return (data?.length ?? 0) > 0;
  }
}
