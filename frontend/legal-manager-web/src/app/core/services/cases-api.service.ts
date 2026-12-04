import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, throwError } from 'rxjs';
import { APP_CONFIG } from '../config/app-config';
import { toApiError } from '../models/api-error';
import { CaseInput, CaseListQuery, LegalCase, Profile } from '../models/case.models';
import { Page } from '../models/client.models';

@Injectable({ providedIn: 'root' })
export class CasesApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${APP_CONFIG.apiUrl}/api/v1`;

  list(q: CaseListQuery): Observable<Page<LegalCase>> {
    let params = new HttpParams().set('page', q.page).set('pageSize', q.pageSize);
    if (q.search.trim()) params = params.set('search', q.search.trim());
    if (q.status) params = params.set('status', q.status);
    if (q.client_id) params = params.set('client_id', q.client_id);
    return this.wrap(this.http.get<Page<LegalCase>>(`${this.base}/cases`, { params }));
  }

  get(id: string): Observable<LegalCase> {
    return this.wrap(this.http.get<LegalCase>(`${this.base}/cases/${id}`));
  }

  create(input: CaseInput): Observable<LegalCase> {
    return this.wrap(this.http.post<LegalCase>(`${this.base}/cases`, input));
  }

  update(id: string, patch: Partial<CaseInput>): Observable<LegalCase> {
    return this.wrap(this.http.patch<LegalCase>(`${this.base}/cases/${id}`, patch));
  }

  remove(id: string): Observable<void> {
    return this.wrap(this.http.delete<void>(`${this.base}/cases/${id}`));
  }

  profiles(): Observable<Profile[]> {
    return this.wrap(this.http.get<{ items: Profile[] }>(`${this.base}/profiles`).pipe(map((r) => r.items)));
  }

  private wrap<T>(source: Observable<T>): Observable<T> {
    return source.pipe(catchError((err) => throwError(() => toApiError(err))));
  }
}
