import type { SupabaseClient } from '@supabase/supabase-js';
import { toAppError } from '../lib/db-error';
import { AppError } from '../lib/errors';
import type { ListDocumentsQuery } from '../validators/documents-files';
import type { Page } from './clients.repository';

export interface DocumentRecord {
  id: string;
  office_id: string;
  client_id: string | null;
  case_id: string | null;
  file_name: string;
  storage_path: string;
  mime_type: string | null;
  size_bytes: number | null;
  created_by: string | null;
  created_at: string;
  client_name?: string | null;
  case_title?: string | null;
}

export interface NewDocument {
  id: string;
  office_id: string;
  client_id: string | null;
  case_id: string | null;
  file_name: string;
  storage_path: string;
  mime_type: string | null;
  size_bytes: number;
}

export interface DocumentsRepo {
  list(q: ListDocumentsQuery): Promise<Page<DocumentRecord>>;
  get(id: string): Promise<DocumentRecord | null>;
  create(doc: NewDocument): Promise<DocumentRecord>;
  softDelete(id: string): Promise<boolean>;
  officeId(): Promise<string>;
  clientExists(id: string): Promise<boolean>;
  getCase(id: string): Promise<{ id: string; client_id: string } | null>;
}

/** Arquivos no Storage (bucket privado). */
export interface FileStorage {
  upload(path: string, data: ArrayBuffer, contentType: string): Promise<void>;
  remove(path: string): Promise<void>;
  signedUrl(path: string, expiresInSeconds: number, downloadName: string): Promise<string>;
}

const BUCKET = 'documents';
const safeTerm = (s: string) => s.replace(/[,()%*\\"']/g, ' ').trim();

export class SupabaseFileStorage implements FileStorage {
  constructor(private readonly sb: SupabaseClient) {}

  async upload(path: string, data: ArrayBuffer, contentType: string): Promise<void> {
    const { error } = await this.sb.storage.from(BUCKET).upload(path, data, { contentType, upsert: false });
    if (error) {
      console.error('Falha no upload ao Storage:', error);
      throw new AppError(503, 'storage_error', 'Não foi possível armazenar o arquivo. Tente novamente.');
    }
  }

  async remove(path: string): Promise<void> {
    const { error } = await this.sb.storage.from(BUCKET).remove([path]);
    if (error) console.error('Falha ao remover arquivo do Storage:', error);
  }

  async signedUrl(path: string, expiresInSeconds: number, downloadName: string): Promise<string> {
    const { data, error } = await this.sb.storage.from(BUCKET).createSignedUrl(path, expiresInSeconds, { download: downloadName });
    if (error || !data) {
      console.error('Falha ao assinar URL:', error);
      throw new AppError(503, 'storage_error', 'Não foi possível gerar o link do arquivo.');
    }
    return data.signedUrl;
  }
}

export class DocumentsRepository implements DocumentsRepo {
  constructor(private readonly sb: SupabaseClient) {}

  async list(q: ListDocumentsQuery): Promise<Page<DocumentRecord>> {
    const from = (q.page - 1) * q.pageSize;
    let query = this.sb
      .from('documents')
      .select('*', { count: 'exact' })
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .range(from, from + q.pageSize - 1);
    if (q.client_id) query = query.eq('client_id', q.client_id);
    if (q.case_id) query = query.eq('case_id', q.case_id);
    const term = q.search ? safeTerm(q.search) : '';
    if (term) query = query.ilike('file_name', `%${term}%`);

    const { data, count, error } = await query;
    if (error) throw toAppError(error);
    return { items: await this.withNames((data ?? []) as DocumentRecord[]), total: count ?? 0, page: q.page, pageSize: q.pageSize };
  }

  async get(id: string): Promise<DocumentRecord | null> {
    const { data, error } = await this.sb.from('documents').select('*').eq('id', id).is('deleted_at', null).maybeSingle();
    if (error) throw toAppError(error);
    return data ? ((await this.withNames([data as DocumentRecord]))[0] ?? null) : null;
  }

  async create(doc: NewDocument): Promise<DocumentRecord> {
    const { data, error } = await this.sb.from('documents').insert(doc).select().single();
    if (error) throw toAppError(error);
    return data as DocumentRecord;
  }

  async softDelete(id: string): Promise<boolean> {
    const { data, error } = await this.sb
      .from('documents').update({ deleted_at: new Date().toISOString() }).eq('id', id).is('deleted_at', null).select('id');
    if (error) throw toAppError(error);
    return (data?.length ?? 0) > 0;
  }

  async officeId(): Promise<string> {
    const { data, error } = await this.sb.rpc('current_office_id');
    if (error) throw toAppError(error);
    if (typeof data !== 'string') throw new AppError(403, 'forbidden', 'Usuário sem escritório associado.');
    return data;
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

  private async withNames(rows: DocumentRecord[]): Promise<DocumentRecord[]> {
    const ids = (key: 'client_id' | 'case_id') => [...new Set(rows.map((r) => r[key]).filter((v): v is string => !!v))];
    const lookup = async (table: string, column: string, keys: string[]) => {
      if (keys.length === 0) return new Map<string, string>();
      const { data, error } = await this.sb.from(table).select(`id, ${column}`).in('id', keys);
      if (error) throw toAppError(error);
      return new Map((data ?? []).map((r) => { const row = r as unknown as Record<string, string>; return [row['id'] as string, row[column] as string]; }));
    };
    const [clients, cases] = await Promise.all([
      lookup('clients', 'name', ids('client_id')),
      lookup('legal_cases', 'title', ids('case_id')),
    ]);
    return rows.map((r) => ({
      ...r,
      client_name: r.client_id ? clients.get(r.client_id) ?? null : null,
      case_title: r.case_id ? cases.get(r.case_id) ?? null : null,
    }));
  }
}
