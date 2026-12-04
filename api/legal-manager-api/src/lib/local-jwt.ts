import { sign, verify } from 'hono/jwt';
import { unauthorized } from './errors';

/** JWT emitido pela PRÓPRIA aplicação (HS256). Independente do Supabase Auth. */
export const ISSUER = 'legal-manager';
export const AUDIENCE = 'legal-manager-api';
export const ACCESS_TTL_SECONDS = 15 * 60;

export interface LocalUser {
  id: string;
  office_id: string;
  email: string;
  role: 'admin' | 'lawyer' | 'assistant';
}

export async function signAccessToken(user: LocalUser, secret: string, nowSeconds = Math.floor(Date.now() / 1000)) {
  return sign(
    {
      sub: user.id,
      office: user.office_id,
      email: user.email,
      role: user.role,
      iss: ISSUER,
      aud: AUDIENCE,
      iat: nowSeconds,
      exp: nowSeconds + ACCESS_TTL_SECONDS,
    },
    secret,
    'HS256',
  );
}

/** O algoritmo é fixado aqui, nunca lido do header do token. */
export async function verifyLocalAccessToken(token: string, secret: string): Promise<LocalUser> {
  try {
    const p = await verify(token, secret, { alg: 'HS256', iss: ISSUER, aud: AUDIENCE });
    if (
      typeof p.sub !== 'string' ||
      typeof p.office !== 'string' ||
      typeof p.email !== 'string' ||
      (p.role !== 'admin' && p.role !== 'lawyer' && p.role !== 'assistant')
    ) {
      throw new Error('claims inválidas');
    }
    return { id: p.sub, office_id: p.office, email: p.email, role: p.role };
  } catch {
    throw unauthorized('Token inválido ou expirado.');
  }
}
