import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import type { AppBindings } from './lib/env';
import { corsMiddleware } from './middlewares/cors';
import { requireAuth } from './middlewares/auth';
import { requireLocalAuth } from './middlewares/local-auth';
import { errorHandler, notFoundHandler } from './middlewares/error-handler';
import { authRoutes } from './routes/auth';
import { casesRoutes } from './routes/cases';
import { clientsRoutes } from './routes/clients';
import { membersRoutes } from './routes/members';
import { movementsRoutes } from './routes/movements';
import { profilesRoutes } from './routes/profiles';
import { tasksRoutes } from './routes/tasks';
import { documentsRoutes } from './routes/documents';
import { dashboardRoutes } from './routes/dashboard';
import { settingsRoutes } from './routes/settings';
import { deadlinesRoutes } from './routes/deadlines';
import { docsRoutes } from './routes/docs';
import { healthRoutes } from './routes/health';
import { meRoutes } from './routes/me';

export function createApp() {
  const app = new Hono<AppBindings>();

  app.use('*', secureHeaders());
  app.use('*', corsMiddleware);
  app.onError(errorHandler);
  app.notFound(notFoundHandler);

  // Pública
  app.route('/health', healthRoutes);
  app.route('/', docsRoutes);

  // Autenticação própria: registrada ANTES do bloco protegido (login/refresh/logout são públicos;
  // me e change-password se protegem sozinhos com o token próprio).
  app.route('/api/v1/auth', authRoutes);

  // Protegida. /me segue com o JWT do Supabase (legado, sai na virada, feat-5).
  // TODAS as demais rotas exigem o token PRÓPRIO e acessam o banco escopadas ao escritório do token.
  const api = new Hono<AppBindings>();
  api.use('/me', requireAuth);
  api.route('/me', meRoutes);
  api.use('*', requireLocalAuth);
  api.route('/clients', clientsRoutes);
  api.route('/cases', casesRoutes);
  api.route('/cases/:caseId/movements', movementsRoutes);
  api.route('/profiles', profilesRoutes);
  api.route('/members', membersRoutes);
  api.route('/tasks', tasksRoutes);
  api.route('/documents', documentsRoutes);
  api.route('/dashboard', dashboardRoutes);
  api.route('/settings', settingsRoutes);
  api.route('/deadlines', deadlinesRoutes);
  app.route('/api/v1', api);

  return app;
}
