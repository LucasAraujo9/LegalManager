import { HttpErrorResponse } from '@angular/common/http';

export interface ApiError {
  status: number;
  code: string;
  message: string;
  details?: { path: string; message: string }[];
}

/** Converte qualquer erro HTTP no formato { status, code, message, details } da nossa API. */
export function toApiError(err: unknown): ApiError {
  if (err instanceof HttpErrorResponse) {
    const body = err.error?.error;
    if (body?.message) {
      return { status: err.status, code: body.code, message: body.message, details: Array.isArray(body.details) ? body.details : undefined };
    }
    if (err.status === 0) return { status: 0, code: 'network', message: 'Não foi possível conectar ao servidor.' };
  }
  return { status: 500, code: 'unknown', message: 'Ocorreu um erro inesperado.' };
}
