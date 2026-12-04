import { Hono } from 'hono';
import type { AppBindings } from '../lib/env';

export const healthRoutes = new Hono<AppBindings>().get('/', (c) =>
  c.json({ status: 'ok', service: 'legal-manager-api', time: new Date().toISOString() }),
);
