import type { AuditWriter } from '../lib/audit';
import type { AuthUser } from '../lib/auth-user';
import { AppError, notFound } from '../lib/errors';
import type { OfficeRecord, ProfileRecord, SettingsRepo } from '../repositories/settings.repository';
import type { UpdateProfileInput } from '../validators/settings';

export interface SettingsData {
  user: { id: string; email: string | null };
  profile: ProfileRecord;
  office: OfficeRecord;
  members: ProfileRecord[];
}

/** Perfil do usuário e dados do escritório. O escritório é somente leitura por enquanto. */
export class SettingsService {
  constructor(
    private readonly repo: SettingsRepo,
    private readonly audit: AuditWriter,
    private readonly user: AuthUser,
  ) {}

  async get(): Promise<SettingsData> {
    const profile = await this.repo.getProfile(this.user.id);
    if (!profile) throw notFound('Perfil não encontrado. Peça ao administrador para criá-lo.');
    const [office, members] = await Promise.all([this.repo.getOffice(profile.office_id), this.repo.listMembers()]);
    if (!office) throw new AppError(403, 'forbidden', 'Escritório não encontrado.');
    return { user: { id: this.user.id, email: this.user.email }, profile, office, members };
  }

  async updateProfile(patch: UpdateProfileInput): Promise<ProfileRecord> {
    const before = await this.repo.getProfile(this.user.id);
    if (!before) throw notFound('Perfil não encontrado.');
    const after = await this.repo.updateProfile(this.user.id, patch);
    if (!after) throw notFound('Perfil não encontrado.');
    await this.audit({
      officeId: after.office_id, userId: this.user.id, action: 'profile.update', entityType: 'profile', entityId: after.id,
      changes: { before: { full_name: before.full_name, oab_number: before.oab_number }, after: { full_name: after.full_name, oab_number: after.oab_number } },
    });
    return after;
  }
}
