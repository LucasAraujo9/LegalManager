import type { CasesService } from '../services/cases.service';
import type { ClientsService } from '../services/clients.service';
import type { DeadlinesService } from '../services/deadlines.service';
import type { DocumentsService } from '../services/documents.service';
import type { MovementsService } from '../services/movements.service';
import type { TasksService } from '../services/tasks.service';
import type { AuthUser } from './auth-user';

/** Bindings do Worker (vars públicas e secrets). */
export interface Env {
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  /** Secret opcional: se presente, tokens são validados como HS256 (chave legada). */
  SUPABASE_JWT_SECRET?: string;
  /** Origens permitidas no CORS, separadas por vírgula. */
  ALLOWED_ORIGINS: string;
  /** "true" habilita /docs e /openapi.json (Swagger). Deixe desligado em produção. */
  ENABLE_DOCS?: string;
}

export interface Variables {
  user: AuthUser;
  accessToken: string;
  clients: ClientsService;
  cases: CasesService;
  movements: MovementsService;
  tasks: TasksService;
  deadlines: DeadlinesService;
  documents: DocumentsService;
}

export type AppBindings = { Bindings: Env; Variables: Variables };
