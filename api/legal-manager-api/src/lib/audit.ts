import type { SupabaseClient } from '@supabase/supabase-js';

export interface AuditEntry {
  officeId: string;
  userId: string;
  action: string; // ex.: 'client.create'
  entityType: string;
  entityId: string;
  changes?: unknown;
}

export type AuditWriter = (entry: AuditEntry) => Promise<void>;

/**
 * Grava em audit_logs (RLS exige office_id e user_id do próprio usuário).
 * Falha de auditoria é registrada no log, mas não derruba a operação já concluída.
 */
export const createAuditWriter = (sb: SupabaseClient): AuditWriter => async (e) => {
  const { error } = await sb.from('audit_logs').insert({
    office_id: e.officeId,
    user_id: e.userId,
    action: e.action,
    entity_type: e.entityType,
    entity_id: e.entityId,
    changes: e.changes ?? null,
  });
  if (error) console.error('Falha ao gravar auditoria:', error);
};
