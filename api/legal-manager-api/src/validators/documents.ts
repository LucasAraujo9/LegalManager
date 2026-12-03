import { z } from 'zod';

const onlyDigits = (v: string) => v.replace(/\D/g, '');
const onlyAlnum = (v: string) => v.replace(/[^0-9A-Za-z]/g, '').toUpperCase();

/** CPF: 11 dígitos, não repetidos, com dígitos verificadores (módulo 11). */
export function isValidCpf(input: string): boolean {
  const cpf = onlyDigits(input);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const digit = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(cpf[i]) * (len + 1 - i);
    const r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return digit(9) === Number(cpf[9]) && digit(10) === Number(cpf[10]);
}

/**
 * CNPJ: aceita o formato numérico e o alfanumérico (vigente desde julho/2026).
 * Valor de cada caractere = código ASCII − 48; os 2 últimos caracteres são dígitos verificadores.
 */
export function isValidCnpj(input: string): boolean {
  const cnpj = onlyAlnum(input);
  if (!/^[0-9A-Z]{12}[0-9]{2}$/.test(cnpj) || /^(.)\1{13}$/.test(cnpj)) return false;
  const value = (ch: string) => ch.charCodeAt(0) - 48;
  const digit = (len: number) => {
    const weights = len === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    let sum = 0;
    for (let i = 0; i < len; i++) sum += value(cnpj[i] as string) * (weights[i] as number);
    const r = sum % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return digit(12) === Number(cnpj[12]) && digit(13) === Number(cnpj[13]);
}

/** Número CNJ: NNNNNNN-DD.AAAA.J.TR.OOOO, com dígito verificador (ISO 7064, módulo 97). */
export function isValidCnj(input: string): boolean {
  const m = /^(\d{7})-(\d{2})\.(\d{4})\.(\d)\.(\d{2})\.(\d{4})$/.exec(input.trim());
  if (!m) return false;
  const [, seq, dd, year, j, tr, origin] = m as unknown as string[];
  const mod97 = (s: string) => {
    let r = 0;
    for (const ch of s) r = (r * 10 + Number(ch)) % 97;
    return r;
  };
  // DD = 98 − ((NNNNNNN AAAA J TR OOOO 00) mod 97)
  const expected = 98 - mod97(`${seq}${year}${j}${tr}${origin}00`);
  return expected === Number(dd);
}

export const cpfSchema = z.string().refine(isValidCpf, 'CPF inválido.');
export const cnpjSchema = z.string().refine(isValidCnpj, 'CNPJ inválido.');
export const cnjSchema = z.string().refine(isValidCnj, 'Número CNJ inválido.');
