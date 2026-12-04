import { Hono } from 'hono';
import type { AppBindings } from '../lib/env';
import { createAuditWriter } from '../lib/audit';
import { createUserClient } from '../lib/supabase';
import { validate } from '../middlewares/validate';
import { TasksRepository } from '../repositories/tasks.repository';
import { TasksService } from '../services/tasks.service';
import { idParamSchema } from '../validators/clients';
import { createTaskSchema, listTasksQuerySchema, updateTaskSchema } from '../validators/tasks';

export const tasksRoutes = new Hono<AppBindings>();

tasksRoutes.use('*', async (c, next) => {
  const sb = createUserClient(c.env, c.get('accessToken'));
  c.set('tasks', new TasksService(new TasksRepository(sb), createAuditWriter(sb), c.get('user').id));
  await next();
});

tasksRoutes
  .get('/', validate('query', listTasksQuerySchema), async (c) => c.json(await c.get('tasks').list(c.req.valid('query'))))
  .get('/:id', validate('param', idParamSchema), async (c) => c.json(await c.get('tasks').get(c.req.valid('param').id)))
  .post('/', validate('json', createTaskSchema), async (c) => c.json(await c.get('tasks').create(c.req.valid('json')), 201))
  .patch('/:id', validate('param', idParamSchema), validate('json', updateTaskSchema), async (c) =>
    c.json(await c.get('tasks').update(c.req.valid('param').id, c.req.valid('json'))))
  .delete('/:id', validate('param', idParamSchema), async (c) => {
    await c.get('tasks').remove(c.req.valid('param').id);
    return c.body(null, 204);
  });
