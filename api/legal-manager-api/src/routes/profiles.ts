import { Hono } from 'hono';
import type { AppBindings } from '../lib/env';
import { toAppError } from '../lib/db-error';
import { requestContext } from '../lib/request-context';

/** Membros ATIVOS do escritório do usuário. Usado em seletores de responsável. */
export const profilesRoutes = new Hono<AppBindings>().get('/', async (c) => {
  const { scope } = requestContext(c);
  const { data, error } = await scope
    .from('users').select('id, full_name, role, oab_number').eq('active', true).is('deleted_at', null).order('full_name');
  if (error) throw toAppError(error);
  return c.json({ items: data ?? [] });
});
