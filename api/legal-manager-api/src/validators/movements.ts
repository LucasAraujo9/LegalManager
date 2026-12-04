import { z } from 'zod';

/** Aceita data (YYYY-MM-DD) ou data/hora ISO. Só data vira meio-dia no fuso de Brasília (evita "voltar um dia"). */
const dateField = z
  .union([z.iso.datetime({ offset: true }), z.iso.date()], 'Data inválida.')
  .transform((v) => (v.length === 10 ? `${v}T12:00:00-03:00` : v));

const description = z.string().trim().min(1, 'Informe a descrição.').max(5000);

export const createMovementSchema = z.object({ movement_date: dateField, description });

export const updateMovementSchema = z
  .object({ movement_date: dateField, description })
  .partial()
  .refine((d) => Object.keys(d).length > 0, 'Nenhum campo informado.');

export const caseParamSchema = z.object({ caseId: z.uuid('Identificador do processo inválido.') });
export const movementParamSchema = z.object({
  caseId: z.uuid('Identificador do processo inválido.'),
  id: z.uuid('Identificador inválido.'),
});

export const listMovementsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
});

export type CreateMovementInput = z.output<typeof createMovementSchema>;
export type UpdateMovementInput = z.output<typeof updateMovementSchema>;
export type ListMovementsQuery = z.output<typeof listMovementsQuerySchema>;
