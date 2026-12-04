import { describe, expect, it } from 'vitest';
import { isValidCnj, isValidCnpj, isValidCpf } from './documents';

describe('CPF', () => {
  it('aceita CPF válido, com ou sem máscara', () => {
    expect(isValidCpf('529.982.247-25')).toBe(true);
    expect(isValidCpf('52998224725')).toBe(true);
  });
  it('rejeita dígito errado, repetidos e tamanho incorreto', () => {
    expect(isValidCpf('529.982.247-26')).toBe(false);
    expect(isValidCpf('111.111.111-11')).toBe(false);
    expect(isValidCpf('123')).toBe(false);
  });
});

describe('CNPJ', () => {
  it('aceita CNPJ numérico válido', () => {
    expect(isValidCnpj('11.222.333/0001-81')).toBe(true);
  });
  it('aceita CNPJ alfanumérico válido (exemplo oficial da Receita)', () => {
    expect(isValidCnpj('12.ABC.345/01DE-35')).toBe(true);
  });
  it('rejeita dígito errado e repetidos', () => {
    expect(isValidCnpj('11.222.333/0001-82')).toBe(false);
    expect(isValidCnpj('00.000.000/0000-00')).toBe(false);
  });
});

describe('Número CNJ', () => {
  it('aceita número com dígito verificador correto (exemplo clássico da Res. CNJ 65)', () => {
    expect(isValidCnj('0002080-25.2012.5.15.0049')).toBe(true);
  });
  it('rejeita formato inválido (sem máscara ou incompleto)', () => {
    expect(isValidCnj('123')).toBe(false);
    expect(isValidCnj('00020802520125150049')).toBe(false);
  });
  it('rejeita dígito verificador incorreto', () => {
    expect(isValidCnj('0002080-26.2012.5.15.0049')).toBe(false);
  });
});
