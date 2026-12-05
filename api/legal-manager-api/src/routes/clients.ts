import { Hono } from 'hono';
import type { AppBindings } from '../lib/env';
import { requestContext } from '../lib/request-context';
import { validate } from '../middlewares/validate';
import { ClientsRepository } from '../repositories/clients.repository';
import { ClientsService } from '../services/clients.service';
import {
  createClientSchema,
  idParamSchema,
  listClientsQuerySchema,
  updateClientSchema,
} from '../validators/clients';

export const clientsRoutes = new Hono<AppBindings>();

/** Monta o service da requisição: banco com o JWT do usuário (RLS ativo). */
clientsRoutes.use('*', async (c, next) => {
  const { scope, audit, user } = requestContext(c);
  c.set('clients', new ClientsService(new ClientsRepository(scope), audit, user.id));
  await next();
});

clientsRoutes
  .get('/', validate('query', listClientsQuerySchema), async (c) =>
    c.json(await c.get('clients').list(c.req.valid('query'))))
  .get('/:id', validate('param', idParamSchema), async (c) =>
    c.json(await c.get('clients').get(c.req.valid('param').id)))
  .post('/', validate('json', createClientSchema), async (c) =>
    c.json(await c.get('clients').create(c.req.valid('json')), 201))
  .patch('/:id', validate('param', idParamSchema), validate('json', updateClientSchema), async (c) =>
    c.json(await c.get('clients').update(c.req.valid('param').id, c.req.valid('json'))))
  .delete('/:id', validate('param', idParamSchema), async (c) => {
    await c.get('clients').remove(c.req.valid('param').id);
    return c.body(null, 204);
  });
