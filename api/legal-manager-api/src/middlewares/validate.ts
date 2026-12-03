import { zValidator } from '@hono/zod-validator';
import type { ZodType } from 'zod';
import { AppError } from '../lib/errors';

type Target = 'json' | 'query' | 'param';

/** Valida a requisição com zod e devolve 422 no formato padrão de erro. */
export const validate = <T extends ZodType>(target: Target, schema: T) =>
  zValidator(target, schema, (result) => {
    if (!result.success) {
      throw new AppError(
        422,
        'validation_error',
        'Dados inválidos.',
        result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      );
    }
  });
