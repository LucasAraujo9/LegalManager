export interface DocumentItem {
  id: string;
  client_id: string | null;
  case_id: string | null;
  file_name: string;
  mime_type: string | null;
  size_bytes: number | null;
  created_at: string;
  client_name: string | null;
  case_title: string | null;
}

export interface DocumentListQuery {
  search: string;
  client_id: string;
  page: number;
  pageSize: number;
}

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const ALLOWED_EXTENSIONS = ['pdf', 'doc', 'docx', 'odt', 'xls', 'xlsx', 'ods', 'csv', 'txt', 'rtf', 'jpg', 'jpeg', 'png', 'webp'];
export const ACCEPT_ATTR = ALLOWED_EXTENSIONS.map((e) => `.${e}`).join(',');

/** Mensagem de erro do arquivo escolhido, ou null se estiver ok (a API valida de novo). */
export function fileProblem(file: { name: string; size: number }): string | null {
  if (file.size === 0) return 'O arquivo está vazio.';
  if (file.size > MAX_FILE_BYTES) return 'O arquivo excede o limite de 10 MB.';
  const ext = file.name.includes('.') ? file.name.split('.').pop()!.toLowerCase() : '';
  if (!ALLOWED_EXTENSIONS.includes(ext)) return `Tipo não permitido. Aceitos: ${ALLOWED_EXTENSIONS.join(', ')}.`;
  return null;
}

export function formatSize(bytes: number | null): string {
  if (bytes === null) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
}
