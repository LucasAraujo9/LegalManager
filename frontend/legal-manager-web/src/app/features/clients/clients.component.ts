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
import { Client, ClientStatus, Page } from '../../core/models/client.models';
import { ClientsApiService } from '../../core/services/clients-api.service';
import { formatDocument } from '../../core/validators/br-documents';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog.component';

type ListState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; page: Page<Client> };

@Component({
  selector: 'app-clients',
  imports: [FormsModule, RouterLink, MatButtonModule, MatIconModule],
  templateUrl: './clients.component.html',
  styleUrl: './clients.component.scss',
})
export class ClientsComponent {
  private readonly api = inject(ClientsApiService);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);

  protected readonly search = signal('');
  protected readonly status = signal<ClientStatus | ''>('');
  protected readonly page = signal(1);
  protected readonly pageSize = 15;
  private readonly refresh = signal(0);

  protected readonly state = signal<ListState>({ kind: 'loading' });
  protected readonly format = formatDocument;

  protected readonly pageInfo = computed(() => {
    const s = this.state();
    if (s.kind !== 'ready') return null;
    const { total, page, pageSize } = s.page;
    const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
    return { from, to: Math.min(page * pageSize, total), total, last: page * pageSize >= total };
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

  protected onSearch(value: string): void {
    this.search.set(value);
    this.page.set(1);
  }

  protected onStatus(value: ClientStatus | ''): void {
    this.status.set(value);
    this.page.set(1);
  }

  protected go(delta: number): void {
    this.page.update((p) => p + delta);
  }

  protected reload(): void {
    this.refresh.update((n) => n + 1);
  }

  protected toggleStatus(c: Client): void {
    const next: ClientStatus = c.status === 'active' ? 'inactive' : 'active';
    this.api.setStatus(c.id, next).subscribe({
      next: () => {
        this.snack.open(next === 'active' ? 'Cliente reativado.' : 'Cliente inativado.', 'OK', { duration: 3000 });
        this.reload();
      },
      error: (e: ApiError) => this.snack.open(e.message, 'OK', { duration: 5000 }),
    });
  }

  protected remove(c: Client): void {
    this.dialog
      .open(ConfirmDialogComponent, {
        data: {
          title: 'Excluir cliente',
          message: `Excluir "${c.name}"? Se houver processos vinculados, a exclusão será recusada e você poderá inativar o cliente.`,
          confirmLabel: 'Excluir',
          danger: true,
        },
      })
      .afterClosed()
      .pipe(
        filter(Boolean),
        switchMap(() => this.api.remove(c.id)),
      )
      .subscribe({
        next: () => {
          this.snack.open('Cliente excluído.', 'OK', { duration: 3000 });
          this.reload();
        },
        error: (e: ApiError) => this.snack.open(e.message, 'OK', { duration: 6000 }),
      });
  }
}
