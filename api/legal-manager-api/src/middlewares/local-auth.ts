import { createMiddleware } from 'hono/factory';
import type { AppBindings } from '../lib/env';
import { AppError, unauthorized } from '../lib/errors';
import { verifyLocalAccessToken } from '../lib/local-jwt';

/** Exige o JWT emitido pela autenticação PRÓPRIA e popula `localUser`. */
export const requireLocalAuth = createMiddleware<AppBindings>(async (c, next) => {
  const secret = c.env.AUTH_JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new AppError(503, 'auth_not_configured', 'Autenticação própria não configurada no servidor.');
  }
  const [scheme, token] = (c.req.header('Authorization') ?? '').split(' ');
  if (scheme !== 'Bearer' || !token) throw unauthorized();

  c.set('localUser', await verifyLocalAccessToken(token, secret));
  await next();
});
