import type { AuditWriter } from '../lib/audit';
import { AppError, forbidden, notFound } from '../lib/errors';
import type { LocalUser } from '../lib/local-jwt';
import { hashPassword } from '../lib/password';
import type { MemberPatch, MemberRecord, MembersRepo } from '../repositories/members.repository';
import type { CreateMemberInput, UpdateMemberInput } from '../validators/members';

const rule = (code: string, message: string) => new AppError(422, code, message);

/**
 * Gestão de membros do escritório pelo administrador.
 *
 * Regras:
 *  - só admin gerencia (conferido NO BANCO a cada chamada: o cargo no token pode estar até 15 min defasado);
 *  - ninguém desativa nem rebaixa a si mesmo;
 *  - o escritório sempre mantém ao menos um admin ativo;
 *  - desativar ou trocar a senha de alguém encerra as sessões dele;
 *  - a senha do próprio admin é trocada em /auth/change-password (exige a senha atual).
 */
export class MembersService {
  constructor(
    private readonly repo: MembersRepo,
    private readonly audit: AuditWriter,
    private readonly actor: LocalUser,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async list(): Promise<MemberRecord[]> {
    await this.assertAdmin();
    return this.repo.list();
  }

  async create(input: CreateMemberInput): Promise<MemberRecord> {
    await this.assertAdmin();
    const created = await this.repo.create({
      email: input.email,
      full_name: input.full_name,
      oab_number: input.oab_number ?? null,
      role: input.role,
      password_hash: await hashPassword(input.temporary_password),
    });
    await this.log('member.create', created.id, { after: { email: created.email, role: created.role } });
    return created;
  }

  async update(id: string, input: UpdateMemberInput): Promise<MemberRecord> {
    await this.assertAdmin();
    const target = await this.mustFind(id);
    const patch: MemberPatch = {};
    if (input.full_name !== undefined) patch.full_name = input.full_name;
    if (input.oab_number !== undefined) patch.oab_number = input.oab_number;

    if (input.role !== undefined && input.role !== target.role) {
      if (id === this.actor.id) throw rule('cannot_change_own_role', 'Você não pode alterar o seu próprio cargo.');
      if (target.role === 'admin') await this.assertOtherAdminRemains(target);
      patch.role = input.role;
    }

    const after = await this.repo.update(id, patch);
    if (!after) throw notFound('Membro não encontrado.');
    await this.log('member.update', id, {
      before: { full_name: target.full_name, oab_number: target.oab_number, role: target.role },
      after: { full_name: after.full_name, oab_number: after.oab_number, role: after.role },
    });
    return after;
  }

  async deactivate(id: string): Promise<MemberRecord> {
    await this.assertAdmin();
    if (id === this.actor.id) throw rule('cannot_deactivate_self', 'Você não pode desativar a si mesmo.');
    const target = await this.mustFind(id);
    if (target.active && target.role === 'admin') await this.assertOtherAdminRemains(target);

    const after = await this.repo.update(id, { active: false });
    if (!after) throw notFound('Membro não encontrado.');
    await this.repo.revokeSessions(id, this.now().toISOString());
    await this.log('member.deactivate', id, { before: { active: target.active }, after: { active: false } });
    return after;
  }

  async reactivate(id: string): Promise<MemberRecord> {
    await this.assertAdmin();
    await this.mustFind(id);
    const after = await this.repo.update(id, { active: true });
    if (!after) throw notFound('Membro não encontrado.');
    await this.log('member.reactivate', id, { after: { active: true } });
    return after;
  }

  /** Define uma senha temporária: o membro será obrigado a trocá-la no próximo acesso. Também destrava a conta. */
  async resetPassword(id: string, temporaryPassword: string): Promise<void> {
    await this.assertAdmin();
    if (id === this.actor.id) {
      throw rule('cannot_reset_own_password', 'Para trocar a sua própria senha, use a troca de senha (exige a senha atual).');
    }
    await this.mustFind(id);
    await this.repo.setTemporaryPassword(id, await hashPassword(temporaryPassword));
    await this.repo.revokeSessions(id, this.now().toISOString());
    await this.log('member.reset_password', id); // a senha nunca vai para a auditoria
  }

  // ---------- internos ----------

  private async assertAdmin(): Promise<void> {
    const me = await this.repo.findById(this.actor.id);
    if (!me || !me.active || me.role !== 'admin') {
      throw forbidden('Apenas administradores podem gerenciar membros.');
    }
  }

  private async mustFind(id: string): Promise<MemberRecord> {
    const m = await this.repo.findById(id);
    if (!m) throw notFound('Membro não encontrado.');
    return m;
  }

  /** `target` é um admin ativo prestes a deixar de ser: precisa sobrar outro admin ativo. */
  private async assertOtherAdminRemains(target: MemberRecord): Promise<void> {
    if (!target.active) return;
    if ((await this.repo.countActiveAdmins()) <= 1) {
      throw rule('last_admin', 'O escritório precisa ter ao menos um administrador ativo.');
    }
  }

  private log(action: string, entityId: string, changes?: unknown): Promise<void> {
    return this.audit({ officeId: this.actor.office_id, userId: this.actor.id, action, entityType: 'member', entityId, changes });
  }
}
