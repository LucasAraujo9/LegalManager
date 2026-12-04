import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, throwError } from 'rxjs';
import { APP_CONFIG } from '../config/app-config';
import { toApiError } from '../models/api-error';
import { Page } from '../models/client.models';
import { Deadline, DeadlineInput, DeadlineListQuery, DeadlineStatus } from '../models/deadline.models';

@Injectable({ providedIn: 'root' })
export class DeadlinesApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${APP_CONFIG.apiUrl}/api/v1/deadlines`;

  list(q: DeadlineListQuery): Observable<Page<Deadline>> {
    let params = new HttpParams().set('page', q.page).set('pageSize', q.pageSize);
    if (q.view) params = params.set('view', q.view);
    if (q.kind) params = params.set('kind', q.kind);
    if (q.search.trim()) params = params.set('search', q.search.trim());
    return this.wrap(this.http.get<Page<Deadline>>(this.base, { params }));
  }

  get(id: string): Observable<Deadline> {
    return this.wrap(this.http.get<Deadline>(`${this.base}/${id}`));
  }

  create(input: DeadlineInput): Observable<Deadline> {
    return this.wrap(this.http.post<Deadline>(this.base, input));
  }

  update(id: string, patch: Partial<DeadlineInput>): Observable<Deadline> {
    return this.wrap(this.http.patch<Deadline>(`${this.base}/${id}`, patch));
  }

  setStatus(id: string, status: DeadlineStatus): Observable<Deadline> {
    return this.update(id, { status });
  }

  remove(id: string): Observable<void> {
    return this.wrap(this.http.delete<void>(`${this.base}/${id}`));
  }

  private wrap<T>(source: Observable<T>): Observable<T> {
    return source.pipe(catchError((err) => throwError(() => toApiError(err))));
  }
}
