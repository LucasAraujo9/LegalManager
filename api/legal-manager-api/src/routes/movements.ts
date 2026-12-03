import { Hono } from 'hono';
import type { AppBindings } from '../lib/env';
import { createAuditWriter } from '../lib/audit';
import { createUserClient } from '../lib/supabase';
import { validate } from '../middlewares/validate';
import { MovementsRepository } from '../repositories/movements.repository';
import { MovementsService } from '../services/movements.service';
import {
  caseParamSchema,
  createMovementSchema,
  listMovementsQuerySchema,
  movementParamSchema,
  updateMovementSchema,
} from '../validators/movements';

/** Montada em /api/v1/cases/:caseId/movements */
export const movementsRoutes = new Hono<AppBindings>();

movementsRoutes.use('*', async (c, next) => {
  const sb = createUserClient(c.env, c.get('accessToken'));
  c.set('movements', new MovementsService(new MovementsRepository(sb), createAuditWriter(sb), c.get('user').id));
  await next();
});

movementsRoutes
  .get('/', validate('param', caseParamSchema), validate('query', listMovementsQuerySchema), async (c) =>
    c.json(await c.get('movements').list(c.req.valid('param').caseId, c.req.valid('query'))))
  .post('/', validate('param', caseParamSchema), validate('json', createMovementSchema), async (c) =>
    c.json(await c.get('movements').create(c.req.valid('param').caseId, c.req.valid('json')), 201))
  .patch('/:id', validate('param', movementParamSchema), validate('json', updateMovementSchema), async (c) => {
    const { caseId, id } = c.req.valid('param');
    return c.json(await c.get('movements').update(caseId, id, c.req.valid('json')));
  })
  .delete('/:id', validate('param', movementParamSchema), async (c) => {
    const { caseId, id } = c.req.valid('param');
    await c.get('movements').remove(caseId, id);
    return c.body(null, 204);
  });
