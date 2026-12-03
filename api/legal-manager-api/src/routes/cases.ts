import { Hono } from 'hono';
import type { AppBindings } from '../lib/env';
import { createAuditWriter } from '../lib/audit';
import { createUserClient } from '../lib/supabase';
import { validate } from '../middlewares/validate';
import { CasesRepository } from '../repositories/cases.repository';
import { CasesService } from '../services/cases.service';
import { createCaseSchema, listCasesQuerySchema, updateCaseSchema } from '../validators/cases';
import { idParamSchema } from '../validators/clients';

export const casesRoutes = new Hono<AppBindings>();

casesRoutes.use('*', async (c, next) => {
  const sb = createUserClient(c.env, c.get('accessToken'));
  c.set('cases', new CasesService(new CasesRepository(sb), createAuditWriter(sb), c.get('user').id));
  await next();
});

casesRoutes
  .get('/', validate('query', listCasesQuerySchema), async (c) => c.json(await c.get('cases').list(c.req.valid('query'))))
  .get('/:id', validate('param', idParamSchema), async (c) => c.json(await c.get('cases').get(c.req.valid('param').id)))
  .post('/', validate('json', createCaseSchema), async (c) => c.json(await c.get('cases').create(c.req.valid('json')), 201))
  .patch('/:id', validate('param', idParamSchema), validate('json', updateCaseSchema), async (c) =>
    c.json(await c.get('cases').update(c.req.valid('param').id, c.req.valid('json'))))
  .delete('/:id', validate('param', idParamSchema), async (c) => {
    await c.get('cases').remove(c.req.valid('param').id);
    return c.body(null, 204);
  });
