import { z } from 'zod';

export const MAX_FILE_BYTES = 10 * 1024 * 1024; // mesmo limite do bucket (10 MB)

/** Extensões aceitas. O tipo informado pelo navegador não é confiável, então a lista é por extensão. */
export const ALLOWED_EXTENSIONS = [
  'pdf', 'doc', 'docx', 'odt', 'xls', 'xlsx', 'ods', 'csv', 'txt', 'rtf', 'jpg', 'jpeg', 'png', 'webp',
] as const;

export const extensionOf = (name: string): string => {
  const i = name.lastIndexOf('.');
  return i < 0 ? '' : name.slice(i + 1).toLowerCase();
};

/** Nome seguro para a chave do Storage (sem acentos, espaços ou caracteres especiais). */
export function safeFileName(name: string): string {
  const clean = name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9._-]+/g, '_');
  const ext = extensionOf(clean);
  const base = ext ? clean.slice(0, -(ext.length + 1)) : clean;
  const stem = base.replace(/^[._]+/, '').slice(0, 100) || 'arquivo';
  return ext ? `${stem}.${ext}` : stem;
}

/** Retorna a mensagem de erro do arquivo, ou null se estiver ok. */
export function fileError(file: { name: string; size: number }): string | null {
  if (file.size === 0) return 'O arquivo está vazio.';
  if (file.size > MAX_FILE_BYTES) return 'O arquivo excede o limite de 10 MB.';
  if (!(ALLOWED_EXTENSIONS as readonly string[]).includes(extensionOf(file.name))) {
    return `Tipo de arquivo não permitido. Aceitos: ${ALLOWED_EXTENSIONS.join(', ')}.`;
  }
  return null;
}

const emptyToUndef = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v);
const optionalUuid = z.preprocess(emptyToUndef, z.uuid('Identificador inválido.').optional());

/** Campos de texto do multipart (o arquivo é validado à parte). */
export const uploadFieldsSchema = z
  .object({ client_id: optionalUuid, case_id: optionalUuid })
  .refine((d) => d.client_id || d.case_id, { message: 'Informe o cliente ou o processo.', path: ['client_id'] });

export const listDocumentsQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  client_id: optionalUuid,
  case_id: optionalUuid,
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type UploadFields = z.output<typeof uploadFieldsSchema>;
export type ListDocumentsQuery = z.output<typeof listDocumentsQuerySchema>;
