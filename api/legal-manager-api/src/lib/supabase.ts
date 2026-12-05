import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppError } from './errors';
import type { Env } from './env';

/**
 * Cliente Supabase que age COMO O USUÁRIO (anon key + JWT dele), de modo que
 * as políticas RLS do banco sejam sempre aplicadas.
 * Os módulos de negócio usam SOMENTE este cliente. A service_role fica restrita a
 * `createServiceClient`, usado apenas pelo módulo de autenticação própria.
 */
export function createUserClient(env: Env, accessToken: string): SupabaseClient {
  return createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

/**
 * Cliente com a chave service_role (ignora RLS). Uso EXCLUSIVO do módulo de autenticação
 * (tabelas users e refresh_tokens, que nem anon nem authenticated conseguem acessar).
 * Nunca exponha este cliente a rotas de negócio. A chave é um secret do Worker.
 */
export function createServiceClient(env: Env): SupabaseClient {
  if (!env.SUPABASE_SERVICE_ROLE_KEY || !env.AUTH_JWT_SECRET || env.AUTH_JWT_SECRET.length < 32) {
    throw new AppError(503, 'auth_not_configured', 'Autenticação própria não configurada no servidor.');
  }
  return createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
