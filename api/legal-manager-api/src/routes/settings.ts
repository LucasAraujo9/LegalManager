import { Hono } from 'hono';
import type { AppBindings } from '../lib/env';
import { requestContext } from '../lib/request-context';
import { validate } from '../middlewares/validate';
import { SettingsRepository } from '../repositories/settings.repository';
import { SettingsService } from '../services/settings.service';
import { updateProfileSchema } from '../validators/settings';

export const settingsRoutes = new Hono<AppBindings>();

const settingsService = (c: Parameters<typeof requestContext>[0]) => {
  const { scope, audit, user } = requestContext(c);
  return new SettingsService(new SettingsRepository(scope), audit, user);
};

settingsRoutes
  .get('/', async (c) => c.json(await settingsService(c).get()))
  .patch('/profile', validate('json', updateProfileSchema), async (c) =>
    c.json(await settingsService(c).updateProfile(c.req.valid('json'))));
