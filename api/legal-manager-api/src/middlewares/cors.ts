import { createMiddleware } from 'hono/factory';
import { cors } from 'hono/cors';
import type { AppBindings } from '../lib/env';

/** CORS restrito às origens configuradas em ALLOWED_ORIGINS. */
export const corsMiddleware = createMiddleware<AppBindings>((c, next) => {
  const allowed = c.env.ALLOWED_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean);
  return cors({
    origin: (origin) => (allowed.includes(origin) ? origin : null),
    allowHeaders: ['Authorization', 'Content-Type'],
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    maxAge: 600,
  })(c, next);
});
