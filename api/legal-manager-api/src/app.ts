import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import type { AppBindings } from './lib/env';
import { corsMiddleware } from './middlewares/cors';
import { requireAuth } from './middlewares/auth';
import { errorHandler, notFoundHandler } from './middlewares/error-handler';
import { authRoutes } from './routes/auth';
import { casesRoutes } from './routes/cases';
import { clientsRoutes } from './routes/clients';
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

  // Protegida: toda rota sob /api/v1 exige JWT válido
  const api = new Hono<AppBindings>();
  api.use('*', requireAuth);
  api.route('/me', meRoutes);
  api.route('/clients', clientsRoutes);
  api.route('/cases', casesRoutes);
  api.route('/cases/:caseId/movements', movementsRoutes);
  api.route('/profiles', profilesRoutes);
  api.route('/tasks', tasksRoutes);
  api.route('/documents', documentsRoutes);
  api.route('/dashboard', dashboardRoutes);
  api.route('/settings', settingsRoutes);
  api.route('/deadlines', deadlinesRoutes);
  app.route('/api/v1', api);

  return app;
}
