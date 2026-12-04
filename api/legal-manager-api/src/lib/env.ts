import type { CasesService } from '../services/cases.service';
import type { ClientsService } from '../services/clients.service';
import type { DeadlinesService } from '../services/deadlines.service';
import type { DocumentsService } from '../services/documents.service';
import type { MovementsService } from '../services/movements.service';
import type { TasksService } from '../services/tasks.service';
import type { AuthUser } from './auth-user';
import type { LocalUser } from './local-jwt';

/** Bindings do Worker (vars públicas e secrets). */
export interface Env {
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  /** Secret opcional: se presente, tokens são validados como HS256 (chave legada). */
  SUPABASE_JWT_SECRET?: string;
  /**
   * Secrets da autenticação própria (feat-1). Opcionais: sem eles as rotas /api/v1/auth
   * respondem 503 e o restante da API continua normal.
   * - SUPABASE_SERVICE_ROLE_KEY: usada APENAS no módulo de auth (tabelas users/refresh_tokens).
   * - AUTH_JWT_SECRET: assina os tokens de acesso (mínimo 32 caracteres).
   */
  SUPABASE_SERVICE_ROLE_KEY?: string;
  AUTH_JWT_SECRET?: string;
  /** Origens permitidas no CORS, separadas por vírgula. */
  ALLOWED_ORIGINS: string;
  /** "true" habilita /docs e /openapi.json (Swagger). Deixe desligado em produção. */
  ENABLE_DOCS?: string;
}

export interface Variables {
  user: AuthUser;
  /** Usuário autenticado pela autenticação PRÓPRIA (rotas /api/v1/auth/me e /change-password). */
  localUser: LocalUser;
  accessToken: string;
  clients: ClientsService;
  cases: CasesService;
  movements: MovementsService;
  tasks: TasksService;
  deadlines: DeadlinesService;
  documents: DocumentsService;
}

export type AppBindings = { Bindings: Env; Variables: Variables };
