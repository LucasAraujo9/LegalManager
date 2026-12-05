import { z } from 'zod';
import { newPasswordSchema } from './auth';

const emptyToNull = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? null : v);

export const roleSchema = z.enum(['admin', 'lawyer', 'assistant']);

export const createMemberSchema = z.object({
  email: z.string().trim().toLowerCase().max(254).email('E-mail inválido.'),
  full_name: z.string().trim().min(2, 'Informe o nome completo.').max(150),
  oab_number: z.preprocess(emptyToNull, z.string().trim().max(30).nullable().optional()),
  role: roleSchema,
  temporary_password: newPasswordSchema,
});

/** Dados cadastrais e cargo. Ativar/desativar e senha têm rotas próprias. */
export const updateMemberSchema = z
  .object({
    full_name: z.string().trim().min(2, 'Informe o nome completo.').max(150),
    oab_number: z.preprocess(emptyToNull, z.string().trim().max(30).nullable().optional()),
    role: roleSchema,
  })
  .partial()
  .refine((d) => Object.keys(d).length > 0, 'Nenhum campo informado.');

export const resetPasswordSchema = z.object({ temporary_password: newPasswordSchema });

export const memberIdSchema = z.object({ id: z.string().uuid('Identificador inválido.') });

export type CreateMemberInput = z.output<typeof createMemberSchema>;
export type UpdateMemberInput = z.output<typeof updateMemberSchema>;
