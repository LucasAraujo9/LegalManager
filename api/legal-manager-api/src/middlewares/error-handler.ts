import type { ErrorHandler, NotFoundHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { AppBindings } from '../lib/env';
import { AppError } from '../lib/errors';

/** Formato único de erro: { error: { code, message, details? } } */
export const errorHandler: ErrorHandler<AppBindings> = (err, c) => {
  if (err instanceof AppError) {
    return c.json({ error: { code: err.code, message: err.message, details: err.details } }, err.status);
  }
  if (err instanceof HTTPException) {
    return c.json({ error: { code: 'http_error', message: err.message } }, err.status);
  }
  console.error('Erro não tratado:', err); // detalhes só no log, nunca na resposta
  return c.json({ error: { code: 'internal_error', message: 'Erro interno do servidor.' } }, 500);
};

export const notFoundHandler: NotFoundHandler<AppBindings> = (c) =>
  c.json({ error: { code: 'not_found', message: 'Rota não encontrada.' } }, 404);
