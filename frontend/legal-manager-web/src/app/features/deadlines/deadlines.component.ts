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
  DEADLINE_KINDS, DEADLINE_KIND_LABEL, Deadline, DeadlineKind, DeadlineStatus, DeadlineView, daysUntil, dueLabel,
} from '../../core/models/deadline.models';
import { DeadlinesApiService } from '../../core/services/deadlines-api.service';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog.component';

type ListState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; page: Page<Deadline> };

@Component({
  selector: 'app-deadlines',
  imports: [DatePipe, FormsModule, RouterLink, MatButtonModule, MatIconModule],
  templateUrl: './deadlines.component.html',
  styleUrl: './deadlines.component.scss',
})
export class DeadlinesComponent {
  private readonly api = inject(DeadlinesApiService);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);

  protected readonly tabs: { value: DeadlineView; label: string }[] = [
    { value: 'upcoming', label: 'Próximos 7 dias' },
    { value: 'overdue', label: 'Vencidos' },
    { value: 'pending', label: 'Pendentes' },
    { value: 'done', label: 'Cumpridos' },
    { value: '', label: 'Todos' },
  ];
  protected readonly kinds = DEADLINE_KINDS;
  protected readonly kindLabel = DEADLINE_KIND_LABEL;
  protected readonly dueLabel = dueLabel;

  protected readonly view = signal<DeadlineView>('pending');
  protected readonly kind = signal<DeadlineKind | ''>('');
  protected readonly search = signal('');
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
      view: this.view(), kind: this.kind(), search: this.search(), page: this.page(), pageSize: this.pageSize, r: this.refresh(),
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

  protected setView(v: DeadlineView): void { this.view.set(v); this.page.set(1); }
  protected onKind(v: DeadlineKind | ''): void { this.kind.set(v); this.page.set(1); }
  protected onSearch(v: string): void { this.search.set(v); this.page.set(1); }
  protected go(delta: number): void { this.page.update((p) => p + delta); }
  protected reload(): void { this.refresh.update((n) => n + 1); }

  protected isOverdue(d: Deadline): boolean { return d.status === 'pending' && daysUntil(d.due_date) < 0; }
  protected isSoon(d: Deadline): boolean { return d.status === 'pending' && daysUntil(d.due_date) >= 0 && daysUntil(d.due_date) <= 3; }

  protected changeStatus(d: Deadline, status: DeadlineStatus): void {
    this.api.setStatus(d.id, status).subscribe({
      next: () => { this.snack.open(status === 'done' ? 'Prazo marcado como cumprido.' : 'Prazo reaberto.', 'OK', { duration: 3000 }); this.reload(); },
      error: (e: ApiError) => this.snack.open(e.message, 'OK', { duration: 5000 }),
    });
  }

  protected remove(d: Deadline): void {
    this.dialog
      .open(ConfirmDialogComponent, {
        data: { title: 'Excluir prazo', message: `Excluir o prazo "${d.description}"?`, confirmLabel: 'Excluir', danger: true },
      })
      .afterClosed()
      .pipe(filter(Boolean), switchMap(() => this.api.remove(d.id)))
      .subscribe({
        next: () => { this.snack.open('Prazo excluído.', 'OK', { duration: 3000 }); this.reload(); },
        error: (e: ApiError) => this.snack.open(e.message, 'OK', { duration: 6000 }),
      });
  }
}
