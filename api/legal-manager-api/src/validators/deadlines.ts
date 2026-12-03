import { z } from 'zod';

export const DEADLINE_KINDS = ['internal', 'procedural'] as const;
export const DEADLINE_STATUSES = ['pending', 'done'] as const;
export const DEADLINE_VIEWS = ['upcoming', 'overdue', 'pending', 'done'] as const;

const emptyToNull = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? null : v);
const uuidOrNull = z.preprocess(emptyToNull, z.uuid('Identificador inválido.').nullable().optional());

export const PROCEDURAL_NEEDS_CASE = 'Prazo processual exige um processo vinculado.';

// ATENÇÃO (regra do projeto): due_date é SEMPRE informada e validada pelo advogado.
// O sistema não calcula prazos processuais (feriados, suspensões, contagem em dias úteis etc.).
const shape = {
  kind: z.enum(DEADLINE_KINDS),
  description: z.string().trim().min(1, 'Informe a descrição.').max(500),
  due_date: z.iso.date('Data de vencimento inválida.'),
  case_id: uuidOrNull,
  assignee_id: uuidOrNull,
  status: z.enum(DEADLINE_STATUSES),
  notes: z.preprocess(emptyToNull, z.string().trim().max(5000).nullable().optional()),
};

export const createDeadlineSchema = z
  .object({ ...shape, status: shape.status.optional() })
  .superRefine((d, ctx) => {
    if (d.kind === 'procedural' && !d.case_id) {
      ctx.addIssue({ code: 'custom', path: ['case_id'], message: PROCEDURAL_NEEDS_CASE });
    }
  });

/** PATCH: a regra "processual exige processo" é checada no service, contra o registro atual. */
export const updateDeadlineSchema = z.object(shape).partial().refine((d) => Object.keys(d).length > 0, 'Nenhum campo informado.');

export const listDeadlinesQuerySchema = z.object({
  /** upcoming = pendentes a vencer nos próximos `days` dias; overdue = pendentes vencidos. */
  view: z.enum(DEADLINE_VIEWS).optional(),
  days: z.coerce.number().int().min(1).max(90).default(7),
  kind: z.enum(DEADLINE_KINDS).optional(),
  case_id: z.preprocess(emptyToNull, z.uuid().optional()),
  assignee_id: z.preprocess(emptyToNull, z.uuid().optional()),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type CreateDeadlineInput = z.output<typeof createDeadlineSchema>;
export type UpdateDeadlineInput = z.output<typeof updateDeadlineSchema>;
export type ListDeadlinesQuery = z.output<typeof listDeadlinesQuerySchema>;
