import { z } from 'zod';

export const TASK_STATUSES = ['pending', 'in_progress', 'completed', 'cancelled'] as const;
export const TASK_PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;

const emptyToNull = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? null : v);
const uuidOrNull = z.preprocess(emptyToNull, z.uuid('Identificador inválido.').nullable().optional());
const dateOrNull = z.preprocess(emptyToNull, z.iso.date('Data inválida.').nullable().optional());

const shape = {
  title: z.string().trim().min(1, 'Informe o título.').max(300),
  description: z.preprocess(emptyToNull, z.string().trim().max(5000).nullable().optional()),
  priority: z.enum(TASK_PRIORITIES),
  status: z.enum(TASK_STATUSES),
  assignee_id: uuidOrNull,
  client_id: uuidOrNull,
  case_id: uuidOrNull,
  start_date: dateOrNull,
  due_date: dateOrNull,
};

/** Data de conclusão não pode ser anterior à de início. */
export const datesError = (start?: string | null, due?: string | null): string | null =>
  start && due && due < start ? 'A data de conclusão não pode ser anterior à data de início.' : null;

export const createTaskSchema = z
  .object({ ...shape, priority: shape.priority.optional(), status: shape.status.optional() })
  .superRefine((d, ctx) => {
    const msg = datesError(d.start_date, d.due_date);
    if (msg) ctx.addIssue({ code: 'custom', path: ['due_date'], message: msg });
  });

/** PATCH: a coerência das datas é checada no service, contra o registro atual. */
export const updateTaskSchema = z.object(shape).partial().refine((d) => Object.keys(d).length > 0, 'Nenhum campo informado.');

export const listTasksQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  /** "open" = pendentes + em andamento. */
  status: z.enum([...TASK_STATUSES, 'open']).optional(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  assignee_id: z.preprocess(emptyToNull, z.uuid().optional()),
  client_id: z.preprocess(emptyToNull, z.uuid().optional()),
  case_id: z.preprocess(emptyToNull, z.uuid().optional()),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type CreateTaskInput = z.output<typeof createTaskSchema>;
export type UpdateTaskInput = z.output<typeof updateTaskSchema>;
export type ListTasksQuery = z.output<typeof listTasksQuerySchema>;
