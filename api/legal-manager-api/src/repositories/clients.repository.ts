import type { SupabaseClient } from '@supabase/supabase-js';
import { toAppError } from '../lib/db-error';
import type { CreateClientInput, ListClientsQuery, UpdateClientInput } from '../validators/clients';

export interface ClientRecord {
  id: string;
  office_id: string;
  person_type: 'fisica' | 'juridica';
  name: string;
  document: string | null;
  email: string | null;
  phone: string | null;
  address: Record<string, string> | null;
  notes: string | null;
  status: 'active' | 'inactive';
  created_at: string;
  updated_at: string;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

/** Contrato usado pelo service (permite testar sem banco). */
export interface ClientsRepo {
  list(q: ListClientsQuery): Promise<Page<ClientRecord>>;
  get(id: string): Promise<ClientRecord | null>;
  create(input: CreateClientInput): Promise<ClientRecord>;
  update(id: string, patch: UpdateClientInput): Promise<ClientRecord | null>;
  countActiveCases(clientId: string): Promise<number>;
  softDelete(id: string): Promise<boolean>;
}

/** Remove caracteres que alterariam a sintaxe do filtro `or=` do PostgREST. */
const safeTerm = (s: string) => s.replace(/[,()%*\\"']/g, ' ').trim();

export class ClientsRepository implements ClientsRepo {
  constructor(private readonly sb: SupabaseClient) {}

  async list(q: ListClientsQuery): Promise<Page<ClientRecord>> {
    const from = (q.page - 1) * q.pageSize;
    let query = this.sb
      .from('clients')
      .select('*', { count: 'exact' })
      .is('deleted_at', null)
      .order('name')
      .range(from, from + q.pageSize - 1);

    if (q.status) query = query.eq('status', q.status);

    const term = q.search ? safeTerm(q.search) : '';
    if (term) {
      const digits = term.replace(/[^0-9A-Za-z]/g, '').toUpperCase();
      query = digits.length >= 3
        ? query.or(`name.ilike.%${term}%,document.ilike.${digits}%`)
        : query.ilike('name', `%${term}%`);
    }

    const { data, count, error } = await query;
    if (error) throw toAppError(error);
    return { items: (data ?? []) as ClientRecord[], total: count ?? 0, page: q.page, pageSize: q.pageSize };
  }

  async get(id: string): Promise<ClientRecord | null> {
    const { data, error } = await this.sb.from('clients').select('*').eq('id', id).is('deleted_at', null).maybeSingle();
    if (error) throw toAppError(error);
    return data as ClientRecord | null;
  }

  async create(input: CreateClientInput): Promise<ClientRecord> {
    const { data, error } = await this.sb.from('clients').insert(input).select().single();
    if (error) throw toAppError(error, 'Já existe um cliente com este CPF/CNPJ.');
    return data as ClientRecord;
  }

  async update(id: string, patch: UpdateClientInput): Promise<ClientRecord | null> {
    const { data, error } = await this.sb
      .from('clients').update(patch).eq('id', id).is('deleted_at', null).select().maybeSingle();
    if (error) throw toAppError(error, 'Já existe um cliente com este CPF/CNPJ.');
    return data as ClientRecord | null;
  }

  async countActiveCases(clientId: string): Promise<number> {
    const { count, error } = await this.sb
      .from('legal_cases').select('id', { count: 'exact', head: true }).eq('client_id', clientId).is('deleted_at', null);
    if (error) throw toAppError(error);
    return count ?? 0;
  }

  async softDelete(id: string): Promise<boolean> {
    const { data, error } = await this.sb
      .from('clients').update({ deleted_at: new Date().toISOString() }).eq('id', id).is('deleted_at', null).select('id');
    if (error) throw toAppError(error);
    return (data?.length ?? 0) > 0;
  }
}
