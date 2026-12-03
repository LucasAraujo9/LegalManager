import type { AuditWriter } from '../lib/audit';
import { AppError, notFound } from '../lib/errors';
import type { Page } from '../repositories/clients.repository';
import type { DocumentRecord, DocumentsRepo, FileStorage } from '../repositories/documents.repository';
import { fileError, safeFileName, type ListDocumentsQuery, type UploadFields } from '../validators/documents-files';

const SIGNED_URL_SECONDS = 60;

const invalid = (path: string, message: string) =>
  new AppError(422, 'validation_error', 'Dados inválidos.', [{ path, message }]);

export interface UploadedFile {
  name: string;
  type: string;
  size: number;
  data: ArrayBuffer;
}

/** Regras de negócio de documentos. Não conhece HTTP nem Supabase. */
export class DocumentsService {
  constructor(
    private readonly repo: DocumentsRepo,
    private readonly storage: FileStorage,
    private readonly audit: AuditWriter,
    private readonly userId: string,
    private readonly newId: () => string = () => crypto.randomUUID(),
  ) {}

  list(q: ListDocumentsQuery): Promise<Page<DocumentRecord>> {
    return this.repo.list(q);
  }

  async upload(file: UploadedFile, fields: UploadFields): Promise<DocumentRecord> {
    const problem = fileError(file);
    if (problem) throw invalid('file', problem);

    let clientId: string | null = fields.client_id ?? null;
    const caseId: string | null = fields.case_id ?? null;
    if (caseId) {
      const found = await this.repo.getCase(caseId);
      if (!found) throw invalid('case_id', 'Processo não encontrado.');
      if (clientId && clientId !== found.client_id) throw invalid('case_id', 'O processo não pertence ao cliente selecionado.');
      clientId = found.client_id;
    } else if (clientId && !(await this.repo.clientExists(clientId))) {
      throw invalid('client_id', 'Cliente não encontrado.');
    }

    const officeId = await this.repo.officeId();
    const id = this.newId();
    const path = `${officeId}/${id}/${safeFileName(file.name)}`;

    await this.storage.upload(path, file.data, file.type || 'application/octet-stream');
    try {
      const created = await this.repo.create({
        id, office_id: officeId, client_id: clientId, case_id: caseId, file_name: file.name.slice(0, 255),
        storage_path: path, mime_type: file.type || null, size_bytes: file.size,
      });
      await this.log('document.upload', created, { after: { file_name: created.file_name, size_bytes: created.size_bytes } });
      return created;
    } catch (e) {
      await this.storage.remove(path); // não deixa arquivo órfão se o registro falhar
      throw e;
    }
  }

  /** Link temporário (60 s) para baixar; o arquivo nunca fica público. */
  async downloadUrl(id: string): Promise<{ url: string; expires_in: number; file_name: string }> {
    const doc = await this.get(id);
    const url = await this.storage.signedUrl(doc.storage_path, SIGNED_URL_SECONDS, doc.file_name);
    await this.log('document.download', doc, null);
    return { url, expires_in: SIGNED_URL_SECONDS, file_name: doc.file_name };
  }

  /** Exclusão lógica: o registro some das listas, mas o arquivo permanece no Storage. */
  async remove(id: string): Promise<void> {
    const doc = await this.get(id);
    if (!(await this.repo.softDelete(id))) throw notFound('Documento não encontrado.');
    await this.log('document.delete', doc, { before: { file_name: doc.file_name } });
  }

  private async get(id: string): Promise<DocumentRecord> {
    const doc = await this.repo.get(id);
    if (!doc) throw notFound('Documento não encontrado.');
    return doc;
  }

  private log(action: string, d: DocumentRecord, changes: unknown): Promise<void> {
    return this.audit({ officeId: d.office_id, userId: this.userId, action, entityType: 'document', entityId: d.id, changes });
  }
}
