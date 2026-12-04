import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, throwError } from 'rxjs';
import { APP_CONFIG } from '../config/app-config';
import { toApiError } from '../models/api-error';

export type MemberRole = 'admin' | 'lawyer' | 'assistant';
export const ROLE_LABEL: Record<MemberRole, string> = { admin: 'Administrador', lawyer: 'Advogado(a)', assistant: 'Assistente' };

export interface MemberProfile {
  id: string;
  office_id: string;
  full_name: string;
  oab_number: string | null;
  role: MemberRole;
}

export interface SettingsData {
  user: { id: string; email: string | null };
  profile: MemberProfile;
  office: { id: string; name: string };
  members: MemberProfile[];
}

@Injectable({ providedIn: 'root' })
export class SettingsApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${APP_CONFIG.apiUrl}/api/v1/settings`;

  get(): Observable<SettingsData> {
    return this.wrap(this.http.get<SettingsData>(this.base));
  }

  updateProfile(input: { full_name: string; oab_number: string | null }): Observable<MemberProfile> {
    return this.wrap(this.http.patch<MemberProfile>(`${this.base}/profile`, input));
  }

  private wrap<T>(source: Observable<T>): Observable<T> {
    return source.pipe(catchError((err) => throwError(() => toApiError(err))));
  }
}
