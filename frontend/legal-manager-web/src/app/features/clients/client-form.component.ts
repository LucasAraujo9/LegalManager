import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ApiError } from '../../core/models/api-error';
import { CASE_STATUS_LABEL, LegalCase } from '../../core/models/case.models';
import { Client, ClientInput } from '../../core/models/client.models';
import { CasesApiService } from '../../core/services/cases-api.service';
import { ClientsApiService } from '../../core/services/clients-api.service';
import { documentValidator, formatDocument } from '../../core/validators/br-documents';

@Component({
  selector: 'app-client-form',
  imports: [ReactiveFormsModule, RouterLink, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatSelectModule],
  templateUrl: './client-form.component.html',
  styleUrl: './client-form.component.scss',
})
export class ClientFormComponent {
  private readonly api = inject(ClientsApiService);
  private readonly casesApi = inject(CasesApiService);
  private readonly router = inject(Router);
  private readonly snack = inject(MatSnackBar);
  private readonly fb = inject(FormBuilder).nonNullable;

  protected readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id');
  protected readonly isEdit = this.id !== null;

  protected readonly loading = signal(this.isEdit);
  protected readonly saving = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly formError = signal<string | null>(null);
  protected readonly cases = signal<LegalCase[] | null>(null);
  protected readonly caseLabel = CASE_STATUS_LABEL;

  protected readonly form = this.fb.group({
    person_type: this.fb.control<'fisica' | 'juridica'>('fisica'),
    name: ['', [Validators.required, Validators.maxLength(200)]],
    document: ['', documentValidator()],
    email: ['', [Validators.email, Validators.maxLength(200)]],
    phone: ['', Validators.maxLength(30)],
    status: this.fb.control<'active' | 'inactive'>('active'),
    notes: ['', Validators.maxLength(5000)],
    address: this.fb.group({
      street: [''], number: [''], complement: [''], district: [''],
      city: [''], state: ['', Validators.maxLength(2)], zip: [''],
    }),
  });

  constructor() {
    // Trocar o tipo de pessoa muda a regra do documento (CPF × CNPJ).
    this.form.controls.person_type.valueChanges.subscribe(() => this.form.controls.document.updateValueAndValidity());

    if (this.id) {
      this.casesApi.list({ search: '', status: '', client_id: this.id, page: 1, pageSize: 50 }).subscribe({
        next: (p) => this.cases.set(p.items),
        error: () => this.cases.set([]), // seção secundária: falha não bloqueia a edição
      });
      this.api.get(this.id).subscribe({
        next: (c) => { this.patch(c); this.loading.set(false); },
        error: (e: ApiError) => { this.loadError.set(e.message); this.loading.set(false); },
      });
    }
  }

  protected get documentLabel(): string {
    return this.form.controls.person_type.value === 'juridica' ? 'CNPJ' : 'CPF';
  }

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    this.formError.set(null);
    const input = this.toInput();

    const request = this.id ? this.api.update(this.id, input) : this.api.create(input);
    request.subscribe({
      next: () => {
        this.snack.open(this.id ? 'Cliente atualizado.' : 'Cliente cadastrado.', 'OK', { duration: 3000 });
        void this.router.navigate(['/clientes']);
      },
      error: (e: ApiError) => { this.saving.set(false); this.showServerError(e); },
    });
  }

  private patch(c: Client): void {
    this.form.patchValue({
      person_type: c.person_type,
      name: c.name,
      document: formatDocument(c.document) === '—' ? '' : formatDocument(c.document),
      email: c.email ?? '',
      phone: c.phone ?? '',
      status: c.status,
      notes: c.notes ?? '',
      address: { street: '', number: '', complement: '', district: '', city: '', state: '', zip: '', ...c.address },
    });
  }

  private toInput(): ClientInput {
    const v = this.form.getRawValue();
    const blank = (s: string) => (s.trim() === '' ? null : s.trim());
    const address = Object.fromEntries(Object.entries(v.address).filter(([, val]) => val.trim() !== '').map(([k, val]) => [k, val.trim()]));
    return {
      person_type: v.person_type,
      name: v.name.trim(),
      document: blank(v.document),
      email: blank(v.email),
      phone: blank(v.phone),
      address: Object.keys(address).length ? address : null,
      notes: blank(v.notes),
      status: v.status,
    };
  }

  /** Mostra erros da API no campo correspondente; os demais, no topo do formulário. */
  private showServerError(e: ApiError): void {
    const known = new Set(Object.keys(this.form.controls));
    let placed = false;
    for (const d of e.details ?? []) {
      const ctrl = known.has(d.path) ? this.form.get(d.path) : null;
      if (ctrl) { ctrl.setErrors({ server: d.message }); ctrl.markAsTouched(); placed = true; }
    }
    if (e.status === 409 && e.code === 'conflict') {
      this.form.controls.document.setErrors({ server: e.message });
      this.form.controls.document.markAsTouched();
      placed = true;
    }
    if (!placed) this.formError.set(e.message);
  }
}
