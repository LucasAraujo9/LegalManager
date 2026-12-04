import { verify, verifyWithJwks } from 'hono/jwt';
import type { Env } from './env';
import type { AuthUser } from './auth-user';
import { unauthorized } from './errors';

const ASYMMETRIC = ['ES256', 'RS256', 'EdDSA'] as const;

/**
 * Valida o JWT emitido pelo Supabase Auth e devolve o usuário.
 * - Com SUPABASE_JWT_SECRET: HS256 (chave legada).
 * - Sem: chaves assimétricas via JWKS do projeto (padrão atual do Supabase).
 * O algoritmo é fixado pela configuração, nunca pelo header do token.
 */
export async function verifyAccessToken(token: string, env: Env): Promise<AuthUser> {
  const issuer = `${env.SUPABASE_URL.replace(/\/$/, '')}/auth/v1`;
  try {
    const payload = env.SUPABASE_JWT_SECRET
      ? await verify(token, env.SUPABASE_JWT_SECRET, { alg: 'HS256', iss: issuer, aud: 'authenticated' })
      : await verifyWithJwks(
          token,
          {
            jwks_uri: `${issuer}/.well-known/jwks.json`,
            allowedAlgorithms: ASYMMETRIC,
            verification: { iss: issuer, aud: 'authenticated' },
          },
          { cf: { cacheTtl: 600, cacheEverything: true } } as RequestInit,
        );

    if (typeof payload.sub !== 'string') throw new Error('sub ausente');
    return {
      id: payload.sub,
      email: typeof payload.email === 'string' ? payload.email : null,
      role: typeof payload.role === 'string' ? payload.role : 'authenticated',
    };
  } catch {
    throw unauthorized('Token inválido ou expirado.');
  }
}
