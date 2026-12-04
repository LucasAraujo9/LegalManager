import { Hono } from 'hono';
import type { AppBindings } from '../lib/env';

/** Retorna o usuário autenticado (prova do fluxo JWT). Perfil virá com a tabela `profiles` (Fase 3). */
export const meRoutes = new Hono<AppBindings>().get('/', (c) => c.json({ user: c.get('user') }));
