/** Erro de aplicação com status HTTP e código estável para o frontend. */
export class AppError extends Error {
  constructor(
    readonly status: 400 | 401 | 403 | 404 | 409 | 422 | 429 | 500 | 503,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

export const unauthorized = (message = 'Autenticação necessária.') =>
  new AppError(401, 'unauthorized', message);
export const forbidden = (message = 'Acesso negado.') => new AppError(403, 'forbidden', message);
export const notFound = (message = 'Recurso não encontrado.') => new AppError(404, 'not_found', message);
