import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, throwError } from 'rxjs';
import { APP_CONFIG } from '../config/app-config';
import { toApiError } from '../models/api-error';
import { Client, ClientInput, ClientListQuery, ClientStatus, Page } from '../models/client.models';

@Injectable({ providedIn: 'root' })
export class ClientsApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${APP_CONFIG.apiUrl}/api/v1/clients`;

  list(q: ClientListQuery): Observable<Page<Client>> {
    let params = new HttpParams().set('page', q.page).set('pageSize', q.pageSize);
    if (q.search.trim()) params = params.set('search', q.search.trim());
    if (q.status) params = params.set('status', q.status);
    return this.wrap(this.http.get<Page<Client>>(this.base, { params }));
  }

  get(id: string): Observable<Client> {
    return this.wrap(this.http.get<Client>(`${this.base}/${id}`));
  }

  create(input: ClientInput): Observable<Client> {
    return this.wrap(this.http.post<Client>(this.base, input));
  }

  update(id: string, patch: Partial<ClientInput>): Observable<Client> {
    return this.wrap(this.http.patch<Client>(`${this.base}/${id}`, patch));
  }

  setStatus(id: string, status: ClientStatus): Observable<Client> {
    return this.update(id, { status });
  }

  remove(id: string): Observable<void> {
    return this.wrap(this.http.delete<void>(`${this.base}/${id}`));
  }

  private wrap<T>(source: Observable<T>): Observable<T> {
    return source.pipe(catchError((err) => throwError(() => toApiError(err))));
  }
}
