import { Hono } from 'hono';
import type { Context } from 'hono';
import type { AppBindings } from '../lib/env';
import { createServiceClient } from '../lib/supabase';
import { requireLocalAuth } from '../middlewares/local-auth';
import { validate } from '../middlewares/validate';
import { AuthRepository } from '../repositories/auth.repository';
import { AuthService } from '../services/auth.service';
import { changePasswordSchema, loginSchema, refreshSchema } from '../validators/auth';

const service = (c: Context<AppBindings>) =>
  // createServiceClient responde 503 se os secrets não estiverem configurados.
  new AuthService(new AuthRepository(createServiceClient(c.env)), c.env.AUTH_JWT_SECRET as string);

/**
 * Autenticação própria (independente do Supabase Auth).
 * Públicas: login, refresh, logout. Protegidas pelo token próprio: me, change-password.
 */
export const authRoutes = new Hono<AppBindings>()
  .post('/login', validate('json', loginSchema), async (c) => {
    const { email, password } = c.req.valid('json');
    return c.json(await service(c).login(email, password));
  })
  .post('/refresh', validate('json', refreshSchema), async (c) => {
    return c.json(await service(c).refresh(c.req.valid('json').refresh_token));
  })
  .post('/logout', validate('json', refreshSchema), async (c) => {
    await service(c).logout(c.req.valid('json').refresh_token);
    return c.body(null, 204);
  })
  .get('/me', requireLocalAuth, async (c) => {
    return c.json({ user: await service(c).me(c.get('localUser').id) });
  })
  .post('/change-password', requireLocalAuth, validate('json', changePasswordSchema), async (c) => {
    return c.json(await service(c).changePassword(c.get('localUser').id, c.req.valid('json')));
  });
