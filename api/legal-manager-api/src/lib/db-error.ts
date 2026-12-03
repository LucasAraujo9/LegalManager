import { AppError } from './errors';

interface DbError {
  code?: string;
  message?: string;
}

/** Traduz erros do PostgREST/Postgres para erros de aplicação. Detalhes internos só vão para o log. */
export function toAppError(error: DbError, conflictMessage = 'Registro duplicado ou em conflito.'): AppError {
  switch (error.code) {
    case '23505': // unique_violation
      return new AppError(409, 'conflict', conflictMessage);
    case '23503': // foreign_key_violation
      return new AppError(409, 'invalid_reference', 'Referência inválida ou registro vinculado.');
    case '23514': // check_violation
    case '22P02': // invalid_text_representation
      return new AppError(422, 'validation_error', 'Dados inválidos.');
    case '42501': // RLS / privilégio
      return new AppError(403, 'forbidden', 'Acesso negado.');
    default:
      console.error('Erro de banco:', error);
      return new AppError(500, 'database_error', 'Erro ao acessar o banco de dados.');
  }
}
