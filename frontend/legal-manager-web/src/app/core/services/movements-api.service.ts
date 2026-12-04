import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, throwError } from 'rxjs';
import { APP_CONFIG } from '../config/app-config';
import { toApiError } from '../models/api-error';
import { Page } from '../models/client.models';
import { Movement, MovementInput } from '../models/movement.models';

@Injectable({ providedIn: 'root' })
export class MovementsApiService {
  private readonly http = inject(HttpClient);

  private url(caseId: string, id?: string): string {
    return `${APP_CONFIG.apiUrl}/api/v1/cases/${caseId}/movements${id ? `/${id}` : ''}`;
  }

  list(caseId: string, page = 1, pageSize = 100): Observable<Page<Movement>> {
    const params = new HttpParams().set('page', page).set('pageSize', pageSize);
    return this.wrap(this.http.get<Page<Movement>>(this.url(caseId), { params }));
  }

  create(caseId: string, input: MovementInput): Observable<Movement> {
    return this.wrap(this.http.post<Movement>(this.url(caseId), input));
  }

  remove(caseId: string, id: string): Observable<void> {
    return this.wrap(this.http.delete<void>(this.url(caseId, id)));
  }

  private wrap<T>(source: Observable<T>): Observable<T> {
    return source.pipe(catchError((err) => throwError(() => toApiError(err))));
  }
}
