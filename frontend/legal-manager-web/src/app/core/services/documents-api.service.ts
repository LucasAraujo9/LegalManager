import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, throwError } from 'rxjs';
import { APP_CONFIG } from '../config/app-config';
import { toApiError } from '../models/api-error';
import { Page } from '../models/client.models';
import { DocumentItem, DocumentListQuery } from '../models/document.models';

@Injectable({ providedIn: 'root' })
export class DocumentsApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${APP_CONFIG.apiUrl}/api/v1/documents`;

  list(q: DocumentListQuery): Observable<Page<DocumentItem>> {
    let params = new HttpParams().set('page', q.page).set('pageSize', q.pageSize);
    if (q.search.trim()) params = params.set('search', q.search.trim());
    if (q.client_id) params = params.set('client_id', q.client_id);
    return this.wrap(this.http.get<Page<DocumentItem>>(this.base, { params }));
  }

  /** Envia o arquivo (multipart). Se houver processo, o cliente é deduzido pela API. */
  upload(file: File, clientId: string, caseId: string): Observable<DocumentItem> {
    const form = new FormData();
    form.append('file', file, file.name);
    if (caseId) form.append('case_id', caseId);
    else if (clientId) form.append('client_id', clientId);
    return this.wrap(this.http.post<DocumentItem>(this.base, form));
  }

  downloadUrl(id: string): Observable<{ url: string; expires_in: number; file_name: string }> {
    return this.wrap(this.http.get<{ url: string; expires_in: number; file_name: string }>(`${this.base}/${id}/download`));
  }

  remove(id: string): Observable<void> {
    return this.wrap(this.http.delete<void>(`${this.base}/${id}`));
  }

  private wrap<T>(source: Observable<T>): Observable<T> {
    return source.pipe(catchError((err) => throwError(() => toApiError(err))));
  }
}
