import type { Context } from 'hono';
import { createAuditWriter, type AuditWriter } from './audit';
import type { AppBindings } from './env';
import type { LocalUser } from './local-jwt';
import { OfficeScope } from './office-scope';
import { createServiceClient } from './supabase';

export interface RequestContext {
  /** Acesso ao banco já escopado ao escritório do usuário autenticado. */
  scope: OfficeScope;
  audit: AuditWriter;
  user: LocalUser;
}

/**
 * Monta, por requisição, o acesso ao banco escopado ao escritório do token próprio.
 * (office_id e user_id vêm do JWT assinado pela API, nunca do corpo da requisição.)
 */
export function requestContext(c: Context<AppBindings>): RequestContext {
  const user = c.get('localUser');
  const client = createServiceClient(c.env); // 503 se os secrets não estiverem configurados
  return { scope: new OfficeScope(client, user.office_id, user.id), audit: createAuditWriter(client), user };
}
