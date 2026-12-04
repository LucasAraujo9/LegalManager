import { z } from 'zod';

const emptyToNull = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? null : v);

/** Perfil do próprio usuário (a RLS/GRANT do banco só permite alterar estes dois campos). */
export const updateProfileSchema = z
  .object({
    full_name: z.string().trim().min(2, 'Informe o nome completo.').max(150),
    oab_number: z.preprocess(emptyToNull, z.string().trim().max(30).nullable().optional()),
  })
  .partial()
  .refine((d) => Object.keys(d).length > 0, 'Nenhum campo informado.');

export type UpdateProfileInput = z.output<typeof updateProfileSchema>;
