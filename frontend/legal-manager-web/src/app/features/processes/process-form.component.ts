import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { forkJoin } from 'rxjs';
import { ApiError } from '../../core/models/api-error';
import { CASE_STATUSES, CASE_STATUS_LABEL, CaseInput, CaseStatus, LegalCase, Profile } from '../../core/models/case.models';
import { Client } from '../../core/models/client.models';
import { AuthService } from '../../core/services/auth.service';
import { CasesApiService } from '../../core/services/cases-api.service';
import { ClientsApiService } from '../../core/services/clients-api.service';
import { cnjValidator, normalizeCnj } from '../../core/validators/br-documents';
import { CaseMovementsComponent } from './case-movements.component';

@Component({
  selector: 'app-process-form',
  imports: [ReactiveFormsModule, RouterLink, CaseMovementsComponent, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatSelectModule],
  templateUrl: './process-form.component.html',
  styleUrl: './process-form.component.scss',
})
export class ProcessFormComponent {
  private readonly casesApi = inject(CasesApiService);
  private readonly clientsApi = inject(ClientsApiService);
  private readonly router = inject(Router);
  private readonly snack = inject(MatSnackBar);
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly route = inject(ActivatedRoute);

  protected readonly id = this.route.snapshot.paramMap.get('id');
  protected readonly isEdit = this.id !== null;

  protected readonly statuses = CASE_STATUSES;
  protected readonly statusLabel = CASE_STATUS_LABEL;

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly formError = signal<string | null>(null);
  protected readonly clients = signal<Client[]>([]);
  protected readonly profiles = signal<Profile[]>([]);

  protected readonly form = this.fb.group({
    client_id: ['', Validators.required],
    title: ['', [Validators.required, Validators.maxLength(300)]],
    cnj_number: ['', cnjValidator()],
    status: this.fb.control<CaseStatus>('active'),
    court: [''],
    instance: [''],
    court_division: [''],
    district: [''],
    legal_area: [''],
    case_class: [''],
    subject: [''],
    opposing_party: [''],
    responsible_id: [''],
    distribution_date: [''],
    notes: ['', Validators.maxLength(5000)],
  });

  constructor() {
    forkJoin({
      clients: this.clientsApi.list({ search: '', status: 'active', page: 1, pageSize: 100 }),
      profiles: this.casesApi.profiles(),
      current: this.id ? this.casesApi.get(this.id) : [null],
    }).subscribe({
      next: ({ clients, profiles, current }) => {
        const items = [...clients.items];
        this.profiles.set(profiles);
        if (current) {
          // cliente do processo pode estar inativo e não vir na lista de ativos
          if (!items.some((c) => c.id === current.client_id)) {
            items.push({ id: current.client_id, name: current.client_name ?? 'Cliente' } as Client);
          }
          this.patch(current);
        } else {
          const preselected = this.route.snapshot.queryParamMap.get('cliente');
          if (preselected) this.form.controls.client_id.setValue(preselected);
          const me = this.auth.session()?.user.id;
          if (me && profiles.some((p) => p.id === me)) this.form.controls.responsible_id.setValue(me);
        }
        this.clients.set(items);
        this.loading.set(false);
      },
      error: (e: ApiError) => { this.loadError.set(e.message); this.loading.set(false); },
    });
  }

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    this.formError.set(null);
    const input = this.toInput();
    const request = this.id ? this.casesApi.update(this.id, input) : this.casesApi.create(input);
    request.subscribe({
      next: () => {
        this.snack.open(this.id ? 'Processo atualizado.' : 'Processo cadastrado.', 'OK', { duration: 3000 });
        void this.router.navigate(['/processos']);
      },
      error: (e: ApiError) => { this.saving.set(false); this.showServerError(e); },
    });
  }

  private patch(c: LegalCase): void {
    this.form.patchValue({
      client_id: c.client_id,
      title: c.title,
      cnj_number: c.cnj_number ?? '',
      status: c.status,
      court: c.court ?? '',
      instance: c.instance ?? '',
      court_division: c.court_division ?? '',
      district: c.district ?? '',
      legal_area: c.legal_area ?? '',
      case_class: c.case_class ?? '',
      subject: c.subject ?? '',
      opposing_party: c.opposing_party ?? '',
      responsible_id: c.responsible_id ?? '',
      distribution_date: c.distribution_date ?? '',
      notes: c.notes ?? '',
    });
  }

  private toInput(): CaseInput {
    const v = this.form.getRawValue();
    const blank = (s: string) => (s.trim() === '' ? null : s.trim());
    return {
      client_id: v.client_id,
      title: v.title.trim(),
      cnj_number: blank(v.cnj_number) ? normalizeCnj(v.cnj_number) : null,
      status: v.status,
      court: blank(v.court),
      instance: blank(v.instance),
      court_division: blank(v.court_division),
      district: blank(v.district),
      legal_area: blank(v.legal_area),
      case_class: blank(v.case_class),
      subject: blank(v.subject),
      opposing_party: blank(v.opposing_party),
      responsible_id: blank(v.responsible_id),
      distribution_date: blank(v.distribution_date),
      notes: blank(v.notes),
    };
  }

  private showServerError(e: ApiError): void {
    let placed = false;
    for (const d of e.details ?? []) {
      const ctrl = this.form.get(d.path);
      if (ctrl) { ctrl.setErrors({ server: d.message }); ctrl.markAsTouched(); placed = true; }
    }
    if (e.status === 409 && e.code === 'conflict') {
      this.form.controls.cnj_number.setErrors({ server: e.message });
      this.form.controls.cnj_number.markAsTouched();
      placed = true;
    }
    if (!placed) this.formError.set(e.message);
  }
}
