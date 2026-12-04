import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSnackBar } from '@angular/material/snack-bar';
import { filter, switchMap } from 'rxjs';
import { ApiError } from '../../core/models/api-error';
import { Movement } from '../../core/models/movement.models';
import { MovementsApiService } from '../../core/services/movements-api.service';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog.component';

/** Histórico cronológico de movimentações de um processo + cadastro manual. */
@Component({
  selector: 'app-case-movements',
  imports: [DatePipe, ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule],
  template: `
    <section class="lm-card">
      <h2 class="section">Movimentações</h2>

      <form class="add" [formGroup]="form" (ngSubmit)="add()" novalidate>
        <mat-form-field appearance="outline" class="date">
          <mat-label>Data</mat-label>
          <input matInput type="date" formControlName="movement_date" />
          @if (form.controls.movement_date.errors?.['required']) { <mat-error>Informe a data.</mat-error> }
          @if (form.controls.movement_date.errors?.['server']) { <mat-error>{{ form.controls.movement_date.errors?.['server'] }}</mat-error> }
        </mat-form-field>
        <mat-form-field appearance="outline" class="desc">
          <mat-label>Descrição da movimentação</mat-label>
          <input matInput formControlName="description" maxlength="5000" />
          @if (form.controls.description.errors?.['required']) { <mat-error>Informe a descrição.</mat-error> }
          @if (form.controls.description.errors?.['server']) { <mat-error>{{ form.controls.description.errors?.['server'] }}</mat-error> }
        </mat-form-field>
        <button mat-flat-button type="submit" [disabled]="saving()">{{ saving() ? 'Salvando…' : 'Adicionar' }}</button>
      </form>
      @if (formError()) { <p class="error" role="alert">{{ formError() }}</p> }

      @if (items() === null && !loadError()) {
        <p class="muted" role="status">Carregando movimentações…</p>
      } @else if (loadError()) {
        <p class="error" role="alert">{{ loadError() }} <button mat-button (click)="load()">Tentar novamente</button></p>
      } @else if (items()!.length === 0) {
        <p class="muted">Nenhuma movimentação registrada. Cadastre a primeira acima.</p>
      } @else {
        <ol class="timeline">
          @for (m of items(); track m.id) {
            <li>
              <span class="dot" [class.integration]="m.source === 'integration'"></span>
              <div class="body">
                <div class="meta">
                  <strong>{{ m.movement_date | date: 'dd/MM/yyyy' }}</strong>
                  <span class="chip" [class.integration]="m.source === 'integration'">
                    {{ m.source === 'manual' ? 'Manual' : 'Integração' + (m.provider ? ' · ' + m.provider : '') }}
                  </span>
                </div>
                <p>{{ m.description }}</p>
              </div>
              @if (m.source === 'manual') {
                <button mat-icon-button (click)="remove(m)" aria-label="Excluir movimentação" title="Excluir">
                  <mat-icon class="material-icons-outlined">delete</mat-icon>
                </button>
              }
            </li>
          }
        </ol>
      }
    </section>
  `,
  styles: `
    :host { display: block; max-width: 960px; margin-top: 16px; }
    .section { font-size: 1rem; font-weight: 600; margin: 0 0 16px; }
    .add { display: flex; gap: 12px; align-items: flex-start; flex-wrap: wrap; }
    .date { width: 180px; }
    .desc { flex: 1; min-width: 240px; }
    .add button { height: 56px; }
    .muted { color: var(--lm-muted); }
    .error { color: var(--lm-danger); font-size: 0.875rem; }
    .timeline { list-style: none; margin: 8px 0 0; padding: 0; }
    .timeline li { display: flex; gap: 12px; align-items: flex-start; padding: 12px 0; border-bottom: 1px solid var(--lm-border); }
    .timeline li:last-child { border-bottom: 0; }
    .dot { width: 10px; height: 10px; border-radius: 50%; background: var(--lm-primary); margin-top: 7px; flex: none; }
    .dot.integration { background: var(--lm-warning); }
    .body { flex: 1; min-width: 0; }
    .meta { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
    .body p { margin: 4px 0 0; white-space: pre-wrap; overflow-wrap: anywhere; }
    .chip { font-size: 0.7rem; font-weight: 600; padding: 2px 8px; border-radius: 999px; background: var(--lm-primary-soft); color: var(--lm-primary); }
    .chip.integration { background: color-mix(in srgb, var(--lm-warning) 16%, transparent); color: var(--lm-warning); }
  `,
})
export class CaseMovementsComponent implements OnInit {
  readonly caseId = input.required<string>();

  private readonly api = inject(MovementsApiService);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);

  protected readonly items = signal<Movement[] | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly formError = signal<string | null>(null);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    movement_date: [this.today(), Validators.required],
    description: ['', [Validators.required, Validators.maxLength(5000)]],
  });

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loadError.set(null);
    this.api.list(this.caseId()).subscribe({
      next: (p) => this.items.set(p.items),
      error: (e: ApiError) => this.loadError.set(e.message),
    });
  }

  protected add(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    this.formError.set(null);
    const { movement_date, description } = this.form.getRawValue();
    this.api.create(this.caseId(), { movement_date, description: description.trim() }).subscribe({
      next: () => {
        this.saving.set(false);
        this.form.controls.description.reset('');
        this.snack.open('Movimentação registrada.', 'OK', { duration: 3000 });
        this.load();
      },
      error: (e: ApiError) => {
        this.saving.set(false);
        const detail = e.details?.[0];
        const ctrl = detail ? this.form.get(detail.path) : null;
        if (ctrl && detail) { ctrl.setErrors({ server: detail.message }); ctrl.markAsTouched(); }
        else this.formError.set(e.message); // inclui 409 de duplicidade
      },
    });
  }

  protected remove(m: Movement): void {
    this.dialog
      .open(ConfirmDialogComponent, {
        data: { title: 'Excluir movimentação', message: 'Excluir esta movimentação do histórico?', confirmLabel: 'Excluir', danger: true },
      })
      .afterClosed()
      .pipe(filter(Boolean), switchMap(() => this.api.remove(this.caseId(), m.id)))
      .subscribe({
        next: () => { this.snack.open('Movimentação excluída.', 'OK', { duration: 3000 }); this.load(); },
        error: (e: ApiError) => this.snack.open(e.message, 'OK', { duration: 6000 }),
      });
  }

  private today(): string {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }
}
