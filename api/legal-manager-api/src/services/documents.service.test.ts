import { describe, expect, it, vi } from 'vitest';
import { DocumentsService, type UploadedFile } from './documents.service';
import type { DocumentRecord, DocumentsRepo, FileStorage } from '../repositories/documents.repository';
import { fileError, safeFileName, uploadFieldsSchema } from '../validators/documents-files';

const OFFICE = 'office-1';
const CLIENT = '11111111-1111-4111-8111-111111111111';
const CASE = '22222222-2222-4222-8222-222222222222';

const record = (over: Partial<DocumentRecord> = {}): DocumentRecord => ({
  id: 'doc-1', office_id: OFFICE, client_id: CLIENT, case_id: null, file_name: 'a.pdf', storage_path: `${OFFICE}/doc-1/a.pdf`,
  mime_type: 'application/pdf', size_bytes: 3, created_by: 'u1', created_at: '', ...over,
});

const file = (over: Partial<UploadedFile> = {}): UploadedFile => ({
  name: 'Procuração João.pdf', type: 'application/pdf', size: 3, data: new ArrayBuffer(3), ...over,
});

function setup(opts: { caseClient?: string | null; clientOk?: boolean; createFails?: boolean; current?: DocumentRecord | null } = {}) {
  const { caseClient = CLIENT, clientOk = true, createFails = false, current = record() } = opts;
  const repo: DocumentsRepo = {
    list: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 20 }),
    get: vi.fn().mockResolvedValue(current),
    create: createFails
      ? vi.fn().mockRejectedValue(new Error('db'))
      : vi.fn().mockImplementation(async (d) => record({ ...d } as Partial<DocumentRecord>)),
    softDelete: vi.fn().mockResolvedValue(true),
    officeId: vi.fn().mockResolvedValue(OFFICE),
    clientExists: vi.fn().mockResolvedValue(clientOk),
    getCase: vi.fn().mockResolvedValue(caseClient ? { id: CASE, client_id: caseClient } : null),
  };
  const storage: FileStorage = {
    upload: vi.fn().mockResolvedValue(undefined),
    remove: vi.fn().mockResolvedValue(undefined),
    signedUrl: vi.fn().mockResolvedValue('https://signed.example/x'),
  };
  const audit = vi.fn().mockResolvedValue(undefined);
  return { repo, storage, audit, service: new DocumentsService(repo, storage, audit, 'u1', () => 'doc-1') };
}

describe('validação de arquivo', () => {
  it('safeFileName remove acentos, espaços e caracteres perigosos', () => {
    expect(safeFileName('Procuração João.pdf')).toBe('Procuracao_Joao.pdf');
    expect(safeFileName('../../etc/passwd.txt')).toBe('etc_passwd.txt');
    expect(safeFileName('.pdf')).toBe('arquivo.pdf');
  });

  it('rejeita vazio, grande demais e extensão não permitida', () => {
    expect(fileError({ name: 'a.pdf', size: 0 })).toMatch(/vazio/);
    expect(fileError({ name: 'a.pdf', size: 11 * 1024 * 1024 })).toMatch(/10 MB/);
    expect(fileError({ name: 'virus.exe', size: 10 })).toMatch(/não permitido/);
    expect(fileError({ name: 'semextensao', size: 10 })).toMatch(/não permitido/);
    expect(fileError({ name: 'FOTO.JPG', size: 10 })).toBeNull();
  });

  it('exige cliente ou processo', () => {
    expect(uploadFieldsSchema.safeParse({}).success).toBe(false);
    expect(uploadFieldsSchema.safeParse({ client_id: '' , case_id: CASE }).success).toBe(true);
  });
});

describe('upload', () => {
  it('grava o arquivo em <escritório>/<id>/<nome seguro> e registra metadados', async () => {
    const { service, storage, repo, audit } = setup();
    await service.upload(file(), { client_id: CLIENT });
    expect(storage.upload).toHaveBeenCalledWith(`${OFFICE}/doc-1/Procuracao_Joao.pdf`, expect.any(ArrayBuffer), 'application/pdf');
    expect(repo.create).toHaveBeenCalledWith(expect.objectContaining({
      office_id: OFFICE, client_id: CLIENT, file_name: 'Procuração João.pdf', size_bytes: 3,
    }));
    expect(audit).toHaveBeenCalledWith(expect.objectContaining({ action: 'document.upload' }));
  });

  it('com processo, deriva o cliente do processo', async () => {
    const { service, repo } = setup();
    await service.upload(file(), { case_id: CASE });
    expect(repo.create).toHaveBeenCalledWith(expect.objectContaining({ case_id: CASE, client_id: CLIENT }));
  });

  it('rejeita processo de outro cliente e vínculo inexistente', async () => {
    await expect(setup({ caseClient: 'outro' }).service.upload(file(), { case_id: CASE, client_id: CLIENT })).rejects.toMatchObject({ status: 422 });
    await expect(setup({ caseClient: null }).service.upload(file(), { case_id: CASE })).rejects.toMatchObject({ status: 422 });
    await expect(setup({ clientOk: false }).service.upload(file(), { client_id: CLIENT })).rejects.toMatchObject({ status: 422 });
  });

  it('não envia ao Storage um arquivo inválido', async () => {
    const { service, storage } = setup();
    await expect(service.upload(file({ name: 'x.exe' }), { client_id: CLIENT })).rejects.toMatchObject({ status: 422 });
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it('remove o arquivo do Storage se o registro no banco falhar', async () => {
    const { service, storage } = setup({ createFails: true });
    await expect(service.upload(file(), { client_id: CLIENT })).rejects.toThrow('db');
    expect(storage.remove).toHaveBeenCalledWith(`${OFFICE}/doc-1/Procuracao_Joao.pdf`);
  });
});

describe('download e exclusão', () => {
  it('gera link assinado de 60 s e audita', async () => {
    const { service, storage, audit } = setup();
    const r = await service.downloadUrl('doc-1');
    expect(r).toEqual({ url: 'https://signed.example/x', expires_in: 60, file_name: 'a.pdf' });
    expect(storage.signedUrl).toHaveBeenCalledWith(`${OFFICE}/doc-1/a.pdf`, 60, 'a.pdf');
    expect(audit).toHaveBeenCalledWith(expect.objectContaining({ action: 'document.download' }));
  });

  it('404 quando o documento não existe', async () => {
    const { service } = setup({ current: null });
    await expect(service.downloadUrl('x')).rejects.toMatchObject({ status: 404 });
    await expect(service.remove('x')).rejects.toMatchObject({ status: 404 });
  });

  it('exclui logicamente sem apagar o arquivo', async () => {
    const { service, repo, storage } = setup();
    await service.remove('doc-1');
    expect(repo.softDelete).toHaveBeenCalledWith('doc-1');
    expect(storage.remove).not.toHaveBeenCalled();
  });
});
