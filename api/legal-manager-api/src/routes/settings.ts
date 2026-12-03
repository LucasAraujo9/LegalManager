import { Hono } from 'hono';
import { createAuditWriter } from '../lib/audit';
import type { AppBindings } from '../lib/env';
import { createUserClient } from '../lib/supabase';
import { validate } from '../middlewares/validate';
import { SettingsRepository } from '../repositories/settings.repository';
import { SettingsService } from '../services/settings.service';
import { updateProfileSchema } from '../validators/settings';

export const settingsRoutes = new Hono<AppBindings>();

settingsRoutes
  .get('/', async (c) => {
    const sb = createUserClient(c.env, c.get('accessToken'));
    return c.json(await new SettingsService(new SettingsRepository(sb), createAuditWriter(sb), c.get('user')).get());
  })
  .patch('/profile', validate('json', updateProfileSchema), async (c) => {
    const sb = createUserClient(c.env, c.get('accessToken'));
    const svc = new SettingsService(new SettingsRepository(sb), createAuditWriter(sb), c.get('user'));
    return c.json(await svc.updateProfile(c.req.valid('json')));
  });
