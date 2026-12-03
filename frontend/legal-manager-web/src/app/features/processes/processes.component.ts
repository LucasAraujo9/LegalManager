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
import { CASE_STATUSES, CASE_STATUS_LABEL, CaseStatus, LegalCase } from '../../core/models/case.models';
import { Page } from '../../core/models/client.models';
import { CasesApiService } from '../../core/services/cases-api.service';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog.component';

type ListState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; page: Page<LegalCase> };

@Component({
  selector: 'app-processes',
  imports: [FormsModule, RouterLink, MatButtonModule, MatIconModule],
  templateUrl: './processes.component.html',
  styleUrl: './processes.component.scss',
})
export class ProcessesComponent {
  private readonly api = inject(CasesApiService);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);

  protected readonly statuses = CASE_STATUSES;
  protected readonly label = CASE_STATUS_LABEL;

  protected readonly search = signal('');
  protected readonly status = signal<CaseStatus | ''>('');
  protected readonly page = signal(1);
  protected readonly pageSize = 15;
  private readonly refresh = signal(0);

  protected readonly state = signal<ListState>({ kind: 'loading' });

  /** Página carregada (null enquanto carrega ou em erro). Tipada, para uso no template. */
  protected readonly ready = computed(() => {
    const s = this.state();
    return s.kind === 'ready' ? s.page : null;
  });

  protected readonly pageInfo = computed(() => {
    const s = this.state();
    if (s.kind !== 'ready') return null;
    const { total, page, pageSize } = s.page;
    return { from: total === 0 ? 0 : (page - 1) * pageSize + 1, to: Math.min(page * pageSize, total), total, last: page * pageSize >= total };
  });

  constructor() {
    const query = computed(() => ({
      search: this.search(), status: this.status(), page: this.page(), pageSize: this.pageSize, r: this.refresh(),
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

  protected onSearch(v: string): void { this.search.set(v); this.page.set(1); }
  protected onStatus(v: CaseStatus | ''): void { this.status.set(v); this.page.set(1); }
  protected go(delta: number): void { this.page.update((p) => p + delta); }
  protected reload(): void { this.refresh.update((n) => n + 1); }

  protected remove(c: LegalCase): void {
    this.dialog
      .open(ConfirmDialogComponent, {
        data: {
          title: 'Excluir processo',
          message: `Excluir "${c.title}"? Para manter o histórico, prefira alterar a situação para Arquivado ou Encerrado.`,
          confirmLabel: 'Excluir',
          danger: true,
        },
      })
      .afterClosed()
      .pipe(filter(Boolean), switchMap(() => this.api.remove(c.id)))
      .subscribe({
        next: () => { this.snack.open('Processo excluído.', 'OK', { duration: 3000 }); this.reload(); },
        error: (e: ApiError) => this.snack.open(e.message, 'OK', { duration: 6000 }),
      });
  }
}
