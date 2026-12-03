import { Hono } from 'hono';
import { createMiddleware } from 'hono/factory';
import { swaggerUI } from '@hono/swagger-ui';
import type { AppBindings } from '../lib/env';
import { buildOpenApi } from '../openapi';

/** Documentação interativa. Só responde quando ENABLE_DOCS="true" (desligar em produção). */
export const docsRoutes = new Hono<AppBindings>();

const docsEnabled = createMiddleware<AppBindings>(async (c, next) => {
  if (c.env.ENABLE_DOCS !== 'true') return c.json({ error: { code: 'not_found', message: 'Rota não encontrada.' } }, 404);
  await next();
});

// Guardas só nos caminhos da documentação (esta sub-app é montada em "/").
docsRoutes.use('/openapi.json', docsEnabled);
docsRoutes.use('/docs', docsEnabled);

docsRoutes.get('/openapi.json', (c) => c.json(buildOpenApi()));
docsRoutes.get('/docs', swaggerUI({ url: '/openapi.json', persistAuthorization: true }));
