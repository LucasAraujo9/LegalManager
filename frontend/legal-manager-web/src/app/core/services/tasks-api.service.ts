import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, throwError } from 'rxjs';
import { APP_CONFIG } from '../config/app-config';
import { toApiError } from '../models/api-error';
import { Page } from '../models/client.models';
import { Task, TaskInput, TaskListQuery, TaskStatus } from '../models/task.models';

@Injectable({ providedIn: 'root' })
export class TasksApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${APP_CONFIG.apiUrl}/api/v1/tasks`;

  list(q: TaskListQuery): Observable<Page<Task>> {
    let params = new HttpParams().set('page', q.page).set('pageSize', q.pageSize);
    if (q.search.trim()) params = params.set('search', q.search.trim());
    if (q.status) params = params.set('status', q.status);
    if (q.priority) params = params.set('priority', q.priority);
    return this.wrap(this.http.get<Page<Task>>(this.base, { params }));
  }

  get(id: string): Observable<Task> {
    return this.wrap(this.http.get<Task>(`${this.base}/${id}`));
  }

  create(input: TaskInput): Observable<Task> {
    return this.wrap(this.http.post<Task>(this.base, input));
  }

  update(id: string, patch: Partial<TaskInput>): Observable<Task> {
    return this.wrap(this.http.patch<Task>(`${this.base}/${id}`, patch));
  }

  setStatus(id: string, status: TaskStatus): Observable<Task> {
    return this.update(id, { status });
  }

  remove(id: string): Observable<void> {
    return this.wrap(this.http.delete<void>(`${this.base}/${id}`));
  }

  private wrap<T>(source: Observable<T>): Observable<T> {
    return source.pipe(catchError((err) => throwError(() => toApiError(err))));
  }
}
