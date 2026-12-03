import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Env } from './env';

/**
 * Cliente Supabase que age COMO O USUÁRIO (anon key + JWT dele), de modo que
 * as políticas RLS do banco sejam sempre aplicadas.
 * A chave service_role NÃO é usada aqui; se um dia for necessária (ex.: webhooks),
 * deve ser um cliente separado, restrito e auditado.
 */
export function createUserClient(env: Env, accessToken: string): SupabaseClient {
  return createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
