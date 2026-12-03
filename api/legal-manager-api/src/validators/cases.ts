import { z } from 'zod';
import { isValidCnj } from './documents';

export const CASE_STATUSES = ['active', 'suspended', 'closed', 'archived'] as const;

/** Aceita CNJ com ou sem máscara (20 dígitos) e devolve no formato NNNNNNN-DD.AAAA.J.TR.OOOO. */
export function normalizeCnj(v: string): string {
  const d = v.replace(/\D/g, '');
  return d.length === 20 ? `${d.slice(0, 7)}-${d.slice(7, 9)}.${d.slice(9, 13)}.${d[13]}.${d.slice(14, 16)}.${d.slice(16)}` : v.trim();
}

const emptyToNull = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? null : v);
const textOrNull = (max: number) => z.preprocess(emptyToNull, z.string().trim().max(max).nullable().optional());
const uuidOrNull = z.preprocess(emptyToNull, z.uuid('Identificador inválido.').nullable().optional());

const cnjField = z
  .preprocess(emptyToNull, z.string().max(40).nullable().optional())
  .transform((v) => (v ? normalizeCnj(v) : null))
  .refine((v) => v === null || isValidCnj(v), 'Número CNJ inválido.');

const shape = {
  client_id: z.uuid('Cliente inválido.'),
  cnj_number: cnjField,
  title: z.string().trim().min(1, 'Informe o título.').max(300),
  court: textOrNull(200),
  instance: textOrNull(100),
  court_division: textOrNull(200),
  district: textOrNull(200),
  legal_area: textOrNull(100),
  case_class: textOrNull(200),
  subject: textOrNull(300),
  opposing_party: textOrNull(300),
  responsible_id: uuidOrNull,
  distribution_date: z.preprocess(emptyToNull, z.iso.date('Data inválida.').nullable().optional()),
  status: z.enum(CASE_STATUSES),
  notes: textOrNull(5000),
};

export const createCaseSchema = z.object({ ...shape, status: shape.status.optional() });
export const updateCaseSchema = z.object(shape).partial().refine((d) => Object.keys(d).length > 0, 'Nenhum campo informado.');

export const listCasesQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  status: z.enum(CASE_STATUSES).optional(),
  client_id: z.preprocess(emptyToNull, z.uuid().optional()),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type CreateCaseInput = z.output<typeof createCaseSchema>;
export type UpdateCaseInput = z.output<typeof updateCaseSchema>;
export type ListCasesQuery = z.output<typeof listCasesQuerySchema>;
