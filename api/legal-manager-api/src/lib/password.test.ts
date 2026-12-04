import { describe, expect, it } from 'vitest';
import { ITERATIONS, hashPassword, verifyPassword } from './password';
import { signAccessToken, verifyLocalAccessToken } from './local-jwt';
import { sign } from 'hono/jwt';

describe('password', () => {
  it('gera hash no formato esperado, com salt diferente a cada vez', async () => {
    const a = await hashPassword('SenhaForte123');
    const b = await hashPassword('SenhaForte123');
    expect(a.startsWith(`pbkdf2-sha256$${ITERATIONS}$`)).toBe(true);
    expect(a).not.toBe(b);
    expect(a).not.toContain('SenhaForte123');
  });

  it('verifica senha certa e errada', async () => {
    const h = await hashPassword('SenhaForte123');
    expect(await verifyPassword('SenhaForte123', h)).toBe(true);
    expect(await verifyPassword('senhaforte123', h)).toBe(false);
    expect(await verifyPassword('', h)).toBe(false);
  });

  it('devolve false para hash malformado ou iterações fora do limite', async () => {
    expect(await verifyPassword('x', 'lixo')).toBe(false);
    expect(await verifyPassword('x', 'md5$1$a$b')).toBe(false);
    expect(await verifyPassword('x', `pbkdf2-sha256$${ITERATIONS + 1}$AAAA$AAAA`)).toBe(false);
    expect(await verifyPassword('x', 'pbkdf2-sha256$0$AAAA$AAAA')).toBe(false);
  });
});

describe('local-jwt', () => {
  const secret = 'segredo-de-teste-com-mais-de-32-caracteres!!';
  const u = { id: 'u1', office_id: 'o1', email: 'a@b.com', role: 'lawyer' as const };

  it('assina e valida', async () => {
    expect(await verifyLocalAccessToken(await signAccessToken(u, secret), secret)).toEqual(u);
  });

  it('rejeita segredo errado, expirado e token do Supabase (outro emissor)', async () => {
    await expect(verifyLocalAccessToken(await signAccessToken(u, secret), 'outro-segredo-qualquer-com-32-caracteres')).rejects.toMatchObject({ status: 401 });
    const old = await signAccessToken(u, secret, Math.floor(Date.now() / 1000) - 3600);
    await expect(verifyLocalAccessToken(old, secret)).rejects.toMatchObject({ status: 401 });
    const supa = await sign(
      { sub: 'u1', iss: 'https://proj.supabase.co/auth/v1', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 600 },
      secret,
      'HS256',
    );
    await expect(verifyLocalAccessToken(supa, secret)).rejects.toMatchObject({ status: 401 });
  });

  it('rejeita cargo inválido nas claims', async () => {
    const t = await sign(
      { sub: 'u1', office: 'o1', email: 'a@b.com', role: 'superadmin', iss: 'legal-manager', aud: 'legal-manager-api', exp: Math.floor(Date.now() / 1000) + 600 },
      secret,
      'HS256',
    );
    await expect(verifyLocalAccessToken(t, secret)).rejects.toMatchObject({ status: 401 });
  });
});
