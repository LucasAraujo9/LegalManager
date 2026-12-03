import { Hono } from 'hono';
import type { AppBindings } from '../lib/env';
import { createAuditWriter } from '../lib/audit';
import { createUserClient } from '../lib/supabase';
import { validate } from '../middlewares/validate';
import { DeadlinesRepository } from '../repositories/deadlines.repository';
import { DeadlinesService } from '../services/deadlines.service';
import { idParamSchema } from '../validators/clients';
import { createDeadlineSchema, listDeadlinesQuerySchema, updateDeadlineSchema } from '../validators/deadlines';

export const deadlinesRoutes = new Hono<AppBindings>();

deadlinesRoutes.use('*', async (c, next) => {
  const sb = createUserClient(c.env, c.get('accessToken'));
  c.set('deadlines', new DeadlinesService(new DeadlinesRepository(sb), createAuditWriter(sb), c.get('user').id));
  await next();
});

deadlinesRoutes
  .get('/', validate('query', listDeadlinesQuerySchema), async (c) => c.json(await c.get('deadlines').list(c.req.valid('query'))))
  .get('/:id', validate('param', idParamSchema), async (c) => c.json(await c.get('deadlines').get(c.req.valid('param').id)))
  .post('/', validate('json', createDeadlineSchema), async (c) => c.json(await c.get('deadlines').create(c.req.valid('json')), 201))
  .patch('/:id', validate('param', idParamSchema), validate('json', updateDeadlineSchema), async (c) =>
    c.json(await c.get('deadlines').update(c.req.valid('param').id, c.req.valid('json'))))
  .delete('/:id', validate('param', idParamSchema), async (c) => {
    await c.get('deadlines').remove(c.req.valid('param').id);
    return c.body(null, 204);
  });
