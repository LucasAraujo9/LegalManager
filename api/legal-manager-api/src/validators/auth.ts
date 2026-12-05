import { z } from 'zod';

/** Política de senha (básica): 10 a 128 caracteres, com ao menos uma letra e um número. */
export const newPasswordSchema = z
  .string()
  .min(10, 'A senha deve ter no mínimo 10 caracteres.')
  .max(128, 'A senha deve ter no máximo 128 caracteres.')
  .regex(/[A-Za-z]/, 'A senha deve conter ao menos uma letra.')
  .regex(/\d/, 'A senha deve conter ao menos um número.');

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().min(3).max(254),
  password: z.string().min(1, 'Informe a senha.').max(128),
});

export const refreshSchema = z.object({
  refresh_token: z.string().min(20).max(200),
});

export const changePasswordSchema = z
  .object({
    current_password: z.string().min(1, 'Informe a senha atual.').max(128),
    new_password: newPasswordSchema,
  })
  .refine((d) => d.current_password !== d.new_password, {
    path: ['new_password'],
    message: 'A nova senha deve ser diferente da atual.',
  });

export type LoginInput = z.output<typeof loginSchema>;
export type ChangePasswordInput = z.output<typeof changePasswordSchema>;
