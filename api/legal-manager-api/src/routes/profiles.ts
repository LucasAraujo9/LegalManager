import { Hono } from 'hono';
import type { AppBindings } from '../lib/env';
import { toAppError } from '../lib/db-error';
import { createUserClient } from '../lib/supabase';

/** Membros do escritório do usuário (RLS limita ao próprio escritório). Usado em seletores de responsável. */
export const profilesRoutes = new Hono<AppBindings>().get('/', async (c) => {
  const sb = createUserClient(c.env, c.get('accessToken'));
  const { data, error } = await sb
    .from('profiles').select('id, full_name, role, oab_number').is('deleted_at', null).order('full_name');
  if (error) throw toAppError(error);
  return c.json({ items: data ?? [] });
});
