import { describe, expect, it } from 'vitest';
import { formatDocument, isValidCnpj, isValidCpf } from './br-documents';

describe('br-documents', () => {
  it('valida CPF', () => {
    expect(isValidCpf('529.982.247-25')).toBe(true);
    expect(isValidCpf('529.982.247-26')).toBe(false);
    expect(isValidCpf('111.111.111-11')).toBe(false);
  });

  it('valida CNPJ numérico e alfanumérico', () => {
    expect(isValidCnpj('11.222.333/0001-81')).toBe(true);
    expect(isValidCnpj('12.ABC.345/01DE-35')).toBe(true);
    expect(isValidCnpj('11.222.333/0001-82')).toBe(false);
  });

  it('formata CPF e CNPJ para exibição', () => {
    expect(formatDocument('52998224725')).toBe('529.982.247-25');
    expect(formatDocument('11222333000181')).toBe('11.222.333/0001-81');
    expect(formatDocument(null)).toBe('—');
  });
});

import { isValidCnj, normalizeCnj } from './br-documents';

describe('CNJ', () => {
  it('valida número CNJ (com ou sem máscara)', () => {
    expect(isValidCnj('0002080-25.2012.5.15.0049')).toBe(true);
    expect(isValidCnj('00020802520125150049')).toBe(true);
    expect(isValidCnj('0002080-26.2012.5.15.0049')).toBe(false);
    expect(isValidCnj('123')).toBe(false);
  });
  it('formata com máscara', () => {
    expect(normalizeCnj('00020802520125150049')).toBe('0002080-25.2012.5.15.0049');
  });
});
