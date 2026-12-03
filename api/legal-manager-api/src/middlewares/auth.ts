import { createMiddleware } from 'hono/factory';
import type { AppBindings } from '../lib/env';
import { unauthorized } from '../lib/errors';
import { verifyAccessToken } from '../lib/jwt';

/** Exige `Authorization: Bearer <jwt>` válido e popula `user` e `accessToken`. */
export const requireAuth = createMiddleware<AppBindings>(async (c, next) => {
  const header = c.req.header('Authorization') ?? '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) throw unauthorized();

  c.set('user', await verifyAccessToken(token, c.env));
  c.set('accessToken', token);
  await next();
});
