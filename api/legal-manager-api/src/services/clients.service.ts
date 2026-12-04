import type { AuditWriter } from '../lib/audit';
import { AppError, notFound } from '../lib/errors';
import type { ClientRecord, ClientsRepo, Page } from '../repositories/clients.repository';
import {
  documentError,
  type CreateClientInput,
  type ListClientsQuery,
  type UpdateClientInput,
} from '../validators/clients';

/** Regras de negócio de clientes. Não conhece HTTP nem Supabase. */
export class ClientsService {
  constructor(
    private readonly repo: ClientsRepo,
    private readonly audit: AuditWriter,
    private readonly userId: string,
  ) {}

  list(q: ListClientsQuery): Promise<Page<ClientRecord>> {
    return this.repo.list(q);
  }

  async get(id: string): Promise<ClientRecord> {
    const client = await this.repo.get(id);
    if (!client) throw notFound('Cliente não encontrado.');
    return client;
  }

  async create(input: CreateClientInput): Promise<ClientRecord> {
    const client = await this.repo.create(input);
    await this.log('client.create', client, { after: client });
    return client;
  }

  async update(id: string, patch: UpdateClientInput): Promise<ClientRecord> {
    const current = await this.get(id);

    // O PATCH pode trocar tipo e/ou documento: valida o resultado final.
    const personType = patch.person_type ?? current.person_type;
    const document = patch.document !== undefined ? patch.document : current.document;
    if (document && (patch.person_type !== undefined || patch.document !== undefined)) {
      const msg = documentError(personType, document);
      if (msg) {
        throw new AppError(422, 'validation_error', 'Dados inválidos.', [{ path: 'document', message: msg }]);
      }
    }

    const updated = await this.repo.update(id, patch);
    if (!updated) throw notFound('Cliente não encontrado.');
    await this.log('client.update', updated, { before: current, after: updated });
    return updated;
  }

  /** Soft delete. Cliente com processos vinculados deve ser inativado, não excluído. */
  async remove(id: string): Promise<void> {
    const current = await this.get(id);
    const cases = await this.repo.countActiveCases(id);
    if (cases > 0) {
      throw new AppError(
        409,
        'client_has_cases',
        `Este cliente possui ${cases} processo(s) vinculado(s). Inative o cliente em vez de excluí-lo.`,
      );
    }
    if (!(await this.repo.softDelete(id))) throw notFound('Cliente não encontrado.');
    await this.log('client.delete', current, { before: current });
  }

  private log(action: string, client: ClientRecord, changes: unknown): Promise<void> {
    return this.audit({
      officeId: client.office_id,
      userId: this.userId,
      action,
      entityType: 'client',
      entityId: client.id,
      changes,
    });
  }
}
