import { Hono } from 'hono';
import type { AppBindings } from '../lib/env';
import { requestContext } from '../lib/request-context';
import { DashboardRepository } from '../repositories/dashboard.repository';
import { DashboardService } from '../services/dashboard.service';

export const dashboardRoutes = new Hono<AppBindings>();

dashboardRoutes.get('/', async (c) => {
  const service = new DashboardService(new DashboardRepository(requestContext(c).scope));
  return c.json(await service.get());
});
