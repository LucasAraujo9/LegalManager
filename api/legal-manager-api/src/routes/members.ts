import { Hono } from 'hono';
import type { Context } from 'hono';
import type { AppBindings } from '../lib/env';
import { requestContext } from '../lib/request-context';
import { validate } from '../middlewares/validate';
import { MembersRepository } from '../repositories/members.repository';
import { MembersService } from '../services/members.service';
import { createMemberSchema, memberIdSchema, resetPasswordSchema, updateMemberSchema } from '../validators/members';

const service = (c: Context<AppBindings>) => {
  const { scope, audit, user } = requestContext(c);
  return new MembersService(new MembersRepository(scope), audit, user);
};

/** Gestão de membros do escritório. Todas as rotas exigem cargo admin (conferido no banco). */
export const membersRoutes = new Hono<AppBindings>()
  .get('/', async (c) => c.json({ items: await service(c).list() }))
  .post('/', validate('json', createMemberSchema), async (c) =>
    c.json(await service(c).create(c.req.valid('json')), 201))
  .patch('/:id', validate('param', memberIdSchema), validate('json', updateMemberSchema), async (c) =>
    c.json(await service(c).update(c.req.valid('param').id, c.req.valid('json'))))
  .post('/:id/deactivate', validate('param', memberIdSchema), async (c) =>
    c.json(await service(c).deactivate(c.req.valid('param').id)))
  .post('/:id/reactivate', validate('param', memberIdSchema), async (c) =>
    c.json(await service(c).reactivate(c.req.valid('param').id)))
  .post('/:id/reset-password', validate('param', memberIdSchema), validate('json', resetPasswordSchema), async (c) => {
    await service(c).resetPassword(c.req.valid('param').id, c.req.valid('json').temporary_password);
    return c.body(null, 204);
  });
