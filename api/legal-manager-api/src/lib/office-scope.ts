import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Acesso ao banco ESCOPADO por escritório (substitui o RLS, que não protege conexões service_role).
 *
 * Regras impostas aqui, em um único lugar:
 *  - select / update / delete: sempre filtram por `office_id` do usuário autenticado;
 *  - insert: grava `office_id` e `created_by` do usuário autenticado, SOBRESCREVENDO qualquer
 *    valor vindo do chamador (nunca confia no corpo da requisição).
 *
 * Os repositórios recebem apenas este objeto, nunca o cliente cru: não há como esquecer o filtro.
 * Vale para tabelas com `office_id` e `created_by` (clients, legal_cases, case_movements, tasks,
 * deadlines, documents) e `users` (sem created_by).
 */
export class OfficeScope {
  constructor(
    private readonly client: SupabaseClient,
    readonly officeId: string,
    readonly userId: string,
  ) {}

  /** O próprio escritório (a tabela `offices` não tem coluna office_id: a chave é o `id`). */
  office() {
    return this.client.from('offices').select('id, name').eq('id', this.officeId).is('deleted_at', null).maybeSingle();
  }

  /**
   * Encerra todas as sessões (refresh tokens) de um usuário DO ESCRITÓRIO. `refresh_tokens` não tem
   * office_id, então primeiro confirma, com o filtro de escritório, que o usuário pertence a ele.
   */
  async revokeUserSessions(userId: string, at: string): Promise<void> {
    const { data, error } = await this.from('users').select('id').eq('id', userId).maybeSingle();
    if (error) throw error;
    if (!data) return;
    const res = await this.client.from('refresh_tokens').update({ revoked_at: at }).eq('user_id', userId).is('revoked_at', null);
    if (res.error) throw res.error;
  }

  from(table: string) {
    const t = this.client.from(table);
    const officeId = this.officeId;
    const userId = this.userId;
    return {
      select: <Q extends string = '*'>(columns?: Q, options?: { count?: 'exact' | 'planned' | 'estimated'; head?: boolean }) =>
        t.select<Q>(columns, options).eq('office_id', officeId),
      insert: (row: object) =>
        // `users` não tem coluna created_by (quem cria o membro fica na auditoria)
        t.insert(table === 'users' ? { ...row, office_id: officeId } : { ...row, office_id: officeId, created_by: userId }),
      update: (patch: object) =>
        // office_id não pode ser trocado por update, mesmo que venha no patch
        t.update({ ...patch, office_id: officeId }).eq('office_id', officeId),
      delete: () => t.delete().eq('office_id', officeId),
    };
  }
}
