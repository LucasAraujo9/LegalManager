import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { catchError, debounceTime, filter, map, of, switchMap, tap } from 'rxjs';
import { ApiError } from '../../core/models/api-error';
import { Page } from '../../core/models/client.models';
import {
  TASK_PRIORITIES, TASK_PRIORITY_LABEL, TASK_STATUS_LABEL, Task, TaskPriority, TaskStatus, TaskView, isOpen, isOverdue,
} from '../../core/models/task.models';
import { TasksApiService } from '../../core/services/tasks-api.service';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog.component';

type ListState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; page: Page<Task> };

@Component({
  selector: 'app-tasks',
  imports: [DatePipe, FormsModule, RouterLink, MatButtonModule, MatIconModule],
  templateUrl: './tasks.component.html',
  styleUrl: './tasks.component.scss',
})
export class TasksComponent {
  private readonly api = inject(TasksApiService);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);

  protected readonly tabs: { value: TaskView; label: string }[] = [
    { value: 'open', label: 'Abertas' },
    { value: 'completed', label: 'Concluídas' },
    { value: 'cancelled', label: 'Canceladas' },
    { value: '', label: 'Todas' },
  ];
  protected readonly priorities = TASK_PRIORITIES;
  protected readonly priorityLabel = TASK_PRIORITY_LABEL;
  protected readonly statusLabel = TASK_STATUS_LABEL;
  protected readonly isOpen = isOpen;
  protected readonly isOverdue = isOverdue;

  protected readonly view = signal<TaskView>('open');
  protected readonly search = signal('');
  protected readonly priority = signal<TaskPriority | ''>('');
  protected readonly page = signal(1);
  protected readonly pageSize = 15;
  private readonly refresh = signal(0);

  protected readonly state = signal<ListState>({ kind: 'loading' });

  protected readonly ready = computed(() => {
    const s = this.state();
    return s.kind === 'ready' ? s.page : null;
  });

  protected readonly pageInfo = computed(() => {
    const p = this.ready();
    if (!p) return null;
    return { from: p.total === 0 ? 0 : (p.page - 1) * p.pageSize + 1, to: Math.min(p.page * p.pageSize, p.total), total: p.total, last: p.page * p.pageSize >= p.total };
  });

  constructor() {
    const query = computed(() => ({
      search: this.search(), status: this.view(), priority: this.priority(), page: this.page(), pageSize: this.pageSize, r: this.refresh(),
    }));

    toObservable(query).pipe(
      debounceTime(250),
      tap(() => this.state.set({ kind: 'loading' })),
      switchMap((q) =>
        this.api.list(q).pipe(
          map((page): ListState => ({ kind: 'ready', page })),
          catchError((e: ApiError) => of<ListState>({ kind: 'error', message: e.message })),
        ),
      ),
      takeUntilDestroyed(),
    ).subscribe((s) => this.state.set(s));
  }

  protected setView(v: TaskView): void { this.view.set(v); this.page.set(1); }
  protected onSearch(v: string): void { this.search.set(v); this.page.set(1); }
  protected onPriority(v: TaskPriority | ''): void { this.priority.set(v); this.page.set(1); }
  protected go(delta: number): void { this.page.update((p) => p + delta); }
  protected reload(): void { this.refresh.update((n) => n + 1); }

  protected changeStatus(t: Task, status: TaskStatus, okMessage: string): void {
    this.api.setStatus(t.id, status).subscribe({
      next: () => { this.snack.open(okMessage, 'OK', { duration: 3000 }); this.reload(); },
      error: (e: ApiError) => this.snack.open(e.message, 'OK', { duration: 5000 }),
    });
  }

  protected remove(t: Task): void {
    this.dialog
      .open(ConfirmDialogComponent, {
        data: {
          title: 'Excluir tarefa',
          message: `Excluir "${t.title}"? Para manter o histórico, prefira cancelar a tarefa.`,
          confirmLabel: 'Excluir',
          danger: true,
        },
      })
      .afterClosed()
      .pipe(filter(Boolean), switchMap(() => this.api.remove(t.id)))
      .subscribe({
        next: () => { this.snack.open('Tarefa excluída.', 'OK', { duration: 3000 }); this.reload(); },
        error: (e: ApiError) => this.snack.open(e.message, 'OK', { duration: 6000 }),
      });
  }
}
