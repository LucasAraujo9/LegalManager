import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/** Remove máscara e padroniza (mantém letras: CNPJ alfanumérico, vigente desde jul/2026). */
export const normalizeDocument = (v: string): string => v.replace(/[^0-9A-Za-z]/g, '').toUpperCase();

export function isValidCpf(input: string): boolean {
  const cpf = input.replace(/\D/g, '');
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const digit = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(cpf[i]) * (len + 1 - i);
    const r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return digit(9) === Number(cpf[9]) && digit(10) === Number(cpf[10]);
}

export function isValidCnpj(input: string): boolean {
  const cnpj = normalizeDocument(input);
  if (!/^[0-9A-Z]{12}[0-9]{2}$/.test(cnpj) || /^(.)\1{13}$/.test(cnpj)) return false;
  const digit = (len: number) => {
    const w = len === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    let sum = 0;
    for (let i = 0; i < len; i++) sum += (cnpj.charCodeAt(i) - 48) * (w[i] as number);
    const r = sum % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return digit(12) === Number(cnpj[12]) && digit(13) === Number(cnpj[13]);
}

/** Valida CPF ou CNPJ conforme o valor do controle irmão `person_type`. Vazio é válido (campo opcional). */
export function documentValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = (control.value as string | null)?.trim();
    if (!value) return null;
    const type = control.parent?.get('person_type')?.value as 'fisica' | 'juridica' | undefined;
    if (type === 'juridica') return isValidCnpj(value) ? null : { cnpj: true };
    return isValidCpf(value) ? null : { cpf: true };
  };
}

/** Formata para exibição (CPF 000.000.000-00 / CNPJ 00.000.000/0000-00). */
export function formatDocument(doc: string | null): string {
  if (!doc) return '—';
  if (doc.length === 11) return doc.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
  if (doc.length === 14) return doc.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, '$1.$2.$3/$4-$5');
  return doc;
}

/** Aceita CNJ com ou sem máscara (20 dígitos) e devolve NNNNNNN-DD.AAAA.J.TR.OOOO. */
export function normalizeCnj(v: string): string {
  const d = v.replace(/\D/g, '');
  return d.length === 20 ? `${d.slice(0, 7)}-${d.slice(7, 9)}.${d.slice(9, 13)}.${d[13]}.${d.slice(14, 16)}.${d.slice(16)}` : v.trim();
}

/** Número CNJ: dígito verificador ISO 7064 (módulo 97). */
export function isValidCnj(input: string): boolean {
  const m = /^(\d{7})-(\d{2})\.(\d{4})\.(\d)\.(\d{2})\.(\d{4})$/.exec(normalizeCnj(input));
  if (!m) return false;
  const [, seq, dd, year, j, tr, origin] = m as unknown as string[];
  let r = 0;
  for (const ch of `${seq}${year}${j}${tr}${origin}00`) r = (r * 10 + Number(ch)) % 97;
  return 98 - r === Number(dd);
}

/** Campo opcional: vazio é válido; preenchido precisa ser um CNJ válido. */
export function cnjValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = (control.value as string | null)?.trim();
    return !value || isValidCnj(value) ? null : { cnj: true };
  };
}
