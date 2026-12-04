import { Hono } from 'hono';
import type { AppBindings } from '../lib/env';
import { createUserClient } from '../lib/supabase';
import { DashboardRepository } from '../repositories/dashboard.repository';
import { DashboardService } from '../services/dashboard.service';

export const dashboardRoutes = new Hono<AppBindings>();

dashboardRoutes.get('/', async (c) => {
  const service = new DashboardService(new DashboardRepository(createUserClient(c.env, c.get('accessToken'))));
  return c.json(await service.get());
});
