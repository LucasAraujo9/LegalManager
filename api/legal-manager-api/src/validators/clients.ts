import { z } from 'zod';
import { isValidCnpj, isValidCpf } from './documents';

export type PersonType = 'fisica' | 'juridica';

/** Remove máscara de CPF/CNPJ (mantém letras: CNPJ alfanumérico) e padroniza em maiúsculas. */
export const normalizeDocument = (v: string): string => v.replace(/[^0-9A-Za-z]/g, '').toUpperCase();

/** Valida o documento conforme o tipo de pessoa. Retorna mensagem de erro ou null. */
export function documentError(personType: PersonType, document: string): string | null {
  return personType === 'fisica'
    ? isValidCpf(document) ? null : 'CPF inválido.'
    : isValidCnpj(document) ? null : 'CNPJ inválido.';
}

const emptyToNull = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? null : v);

const documentField = z.preprocess(emptyToNull, z.string().max(30).nullable().optional())
  .transform((v) => (v ? normalizeDocument(v) : null));

const address = z.object({
  street: z.string().max(200),
  number: z.string().max(20),
  complement: z.string().max(100),
  district: z.string().max(100),
  city: z.string().max(100),
  state: z.string().length(2),
  zip: z.string().max(10),
}).partial();

const textOrNull = (max: number) => z.preprocess(emptyToNull, z.string().trim().max(max).nullable().optional());

const shape = {
  person_type: z.enum(['fisica', 'juridica']),
  name: z.string().trim().min(1, 'Informe o nome.').max(200),
  document: documentField,
  email: z.preprocess(emptyToNull, z.email('E-mail inválido.').max(200).nullable().optional()),
  phone: textOrNull(30),
  address: address.nullable().optional(),
  notes: textOrNull(5000),
  status: z.enum(['active', 'inactive']),
};

export const createClientSchema = z
  .object({ ...shape, status: shape.status.optional() })
  .superRefine((d, ctx) => {
    if (d.document) {
      const msg = documentError(d.person_type, d.document);
      if (msg) ctx.addIssue({ code: 'custom', path: ['document'], message: msg });
    }
  });

/** PATCH: todos os campos opcionais; a consistência documento × tipo é checada no service (usa o registro atual). */
export const updateClientSchema = z.object(shape).partial().refine((d) => Object.keys(d).length > 0, 'Nenhum campo informado.');

export const listClientsQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  status: z.enum(['active', 'inactive']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const idParamSchema = z.object({ id: z.uuid('Identificador inválido.') });

export type CreateClientInput = z.output<typeof createClientSchema>;
export type UpdateClientInput = z.output<typeof updateClientSchema>;
export type ListClientsQuery = z.output<typeof listClientsQuerySchema>;
