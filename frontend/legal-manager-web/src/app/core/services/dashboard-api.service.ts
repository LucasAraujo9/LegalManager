import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, throwError } from 'rxjs';
import { APP_CONFIG } from '../config/app-config';
import { toApiError } from '../models/api-error';
import { DashboardResponse } from '../models/dashboard.models';

@Injectable({ providedIn: 'root' })
export class DashboardApiService {
  private readonly http = inject(HttpClient);

  get(): Observable<DashboardResponse> {
    return this.http
      .get<DashboardResponse>(`${APP_CONFIG.apiUrl}/api/v1/dashboard`)
      .pipe(catchError((err) => throwError(() => toApiError(err))));
  }
}
