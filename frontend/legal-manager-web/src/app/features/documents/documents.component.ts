import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { catchError, debounceTime, filter, forkJoin, map, of, switchMap, tap } from 'rxjs';
import { ApiError } from '../../core/models/api-error';
import { LegalCase } from '../../core/models/case.models';
import { Client, Page } from '../../core/models/client.models';
import { ACCEPT_ATTR, DocumentItem, fileProblem, formatSize } from '../../core/models/document.models';
import { CasesApiService } from '../../core/services/cases-api.service';
import { ClientsApiService } from '../../core/services/clients-api.service';
import { DocumentsApiService } from '../../core/services/documents-api.service';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog.component';

type ListState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; page: Page<DocumentItem> };

@Component({
  selector: 'app-documents',
  imports: [DatePipe, FormsModule, MatButtonModule, MatIconModule],
  templateUrl: './documents.component.html',
  styleUrl: './documents.component.scss',
})
export class DocumentsComponent {
  private readonly api = inject(DocumentsApiService);
  private readonly clientsApi = inject(ClientsApiService);
  private readonly casesApi = inject(CasesApiService);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);

  protected readonly accept = ACCEPT_ATTR;
  protected readonly formatSize = formatSize;

  // filtros da lista
  protected readonly search = signal('');
  protected readonly filterClient = signal('');
  protected readonly page = signal(1);
  protected readonly pageSize = 15;
  private readonly refresh = signal(0);
  protected readonly state = signal<ListState>({ kind: 'loading' });

  // vínculos (selects)
  protected readonly clients = signal<Client[]>([]);
  protected readonly cases = signal<LegalCase[]>([]);

  // envio
  protected readonly uploadClient = signal('');
  protected readonly uploadCase = signal('');
  protected readonly file = signal<File | null>(null);
  protected readonly uploading = signal(false);
  protected readonly uploadError = signal<string | null>(null);
  protected readonly casesOfClient = computed(() => {
    const c = this.uploadClient();
    return c ? this.cases().filter((x) => x.client_id === c) : this.cases();
  });
  protected readonly canUpload = computed(() => !!this.file() && (!!this.uploadClient() || !!this.uploadCase()) && !this.uploading());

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
    forkJoin({
      clients: this.clientsApi.list({ search: '', status: '', page: 1, pageSize: 100 }),
      cases: this.casesApi.list({ search: '', status: '', page: 1, pageSize: 100 }),
    }).subscribe({
      next: ({ clients, cases }) => { this.clients.set(clients.items); this.cases.set(cases.items); },
      error: (e: ApiError) => this.snack.open(e.message, 'OK', { duration: 5000 }),
    });

    const query = computed(() => ({
      search: this.search(), client_id: this.filterClient(), page: this.page(), pageSize: this.pageSize, r: this.refresh(),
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
  protected onFilterClient(v: string): void { this.filterClient.set(v); this.page.set(1); }
  protected go(delta: number): void { this.page.update((p) => p + delta); }
  protected reload(): void { this.refresh.update((n) => n + 1); }

  protected onUploadClient(v: string): void {
    this.uploadClient.set(v);
    const c = this.uploadCase();
    if (c && v && this.cases().find((x) => x.id === c)?.client_id !== v) this.uploadCase.set('');
  }

  protected onUploadCase(v: string): void {
    this.uploadCase.set(v);
    const found = this.cases().find((x) => x.id === v);
    if (found) this.uploadClient.set(found.client_id);
  }

  protected onFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const f = input.files?.[0] ?? null;
    const problem = f ? fileProblem(f) : null;
    this.uploadError.set(problem);
    this.file.set(problem ? null : f);
    if (problem) input.value = '';
  }

  protected upload(input: HTMLInputElement): void {
    const f = this.file();
    if (!f || !this.canUpload()) return;
    this.uploading.set(true);
    this.uploadError.set(null);
    this.api.upload(f, this.uploadClient(), this.uploadCase()).subscribe({
      next: () => {
        this.uploading.set(false);
        this.file.set(null);
        input.value = '';
        this.snack.open('Documento enviado.', 'OK', { duration: 3000 });
        this.page.set(1);
        this.reload();
      },
      error: (e: ApiError) => {
        this.uploading.set(false);
        this.uploadError.set(e.details?.[0]?.message ?? e.message);
      },
    });
  }

  protected download(d: DocumentItem): void {
    this.api.downloadUrl(d.id).subscribe({
      next: ({ url, file_name }) => {
        const a = document.createElement('a');
        a.href = url;
        a.download = file_name;
        a.rel = 'noopener';
        document.body.appendChild(a);
        a.click();
        a.remove();
      },
      error: (e: ApiError) => this.snack.open(e.message, 'OK', { duration: 5000 }),
    });
  }

  protected remove(d: DocumentItem): void {
    this.dialog
      .open(ConfirmDialogComponent, {
        data: { title: 'Excluir documento', message: `Excluir "${d.file_name}"? Ele deixará de aparecer na lista.`, confirmLabel: 'Excluir', danger: true },
      })
      .afterClosed()
      .pipe(filter(Boolean), switchMap(() => this.api.remove(d.id)))
      .subscribe({
        next: () => { this.snack.open('Documento excluído.', 'OK', { duration: 3000 }); this.reload(); },
        error: (e: ApiError) => this.snack.open(e.message, 'OK', { duration: 6000 }),
      });
  }
}
