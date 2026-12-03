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
import { LegalCase, Profile } from '../../core/models/case.models';
import { DEADLINE_KINDS, DEADLINE_KIND_LABEL, Deadline, DeadlineInput, DeadlineKind, DeadlineStatus } from '../../core/models/deadline.models';
import { AuthService } from '../../core/services/auth.service';
import { CasesApiService } from '../../core/services/cases-api.service';
import { DeadlinesApiService } from '../../core/services/deadlines-api.service';

@Component({
  selector: 'app-deadline-form',
  imports: [ReactiveFormsModule, RouterLink, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatSelectModule],
  templateUrl: './deadline-form.component.html',
  styleUrl: './deadline-form.component.scss',
})
export class DeadlineFormComponent {
  private readonly api = inject(DeadlinesApiService);
  private readonly casesApi = inject(CasesApiService);
  private readonly router = inject(Router);
  private readonly snack = inject(MatSnackBar);
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly route = inject(ActivatedRoute);

  protected readonly id = this.route.snapshot.paramMap.get('id');
  protected readonly isEdit = this.id !== null;
  protected readonly kinds = DEADLINE_KINDS;
  protected readonly kindLabel = DEADLINE_KIND_LABEL;

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly formError = signal<string | null>(null);
  protected readonly cases = signal<LegalCase[]>([]);
  protected readonly profiles = signal<Profile[]>([]);

  protected readonly form = this.fb.group({
    kind: this.fb.control<DeadlineKind>('procedural'),
    description: ['', [Validators.required, Validators.maxLength(500)]],
    due_date: ['', Validators.required],
    case_id: [''],
    assignee_id: [''],
    status: this.fb.control<DeadlineStatus>('pending'),
    notes: ['', Validators.maxLength(5000)],
  });

  constructor() {
    // Prazo processual exige processo; prazo interno não.
    this.form.controls.kind.valueChanges.subscribe((k) => this.applyKind(k));
    this.applyKind(this.form.controls.kind.value);

    forkJoin({
      cases: this.casesApi.list({ search: '', status: '', page: 1, pageSize: 100 }),
      profiles: this.casesApi.profiles(),
      current: this.id ? this.api.get(this.id) : [null],
    }).subscribe({
      next: ({ cases, profiles, current }) => {
        const items = [...cases.items];
        this.profiles.set(profiles);
        if (current) {
          if (current.case_id && !items.some((c) => c.id === current.case_id)) {
            items.push({ id: current.case_id, title: current.case_title ?? 'Processo', cnj_number: current.case_cnj_number } as LegalCase);
          }
          this.patch(current);
        } else {
          const preselected = this.route.snapshot.queryParamMap.get('processo');
          if (preselected) this.form.controls.case_id.setValue(preselected);
          const me = this.auth.session()?.user.id;
          if (me && profiles.some((p) => p.id === me)) this.form.controls.assignee_id.setValue(me);
        }
        this.cases.set(items);
        this.loading.set(false);
      },
      error: (e: ApiError) => { this.loadError.set(e.message); this.loading.set(false); },
    });
  }

  protected get isProcedural(): boolean {
    return this.form.controls.kind.value === 'procedural';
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
        this.snack.open(this.id ? 'Prazo atualizado.' : 'Prazo cadastrado.', 'OK', { duration: 3000 });
        void this.router.navigate(['/prazos']);
      },
      error: (e: ApiError) => { this.saving.set(false); this.showServerError(e); },
    });
  }

  private applyKind(kind: DeadlineKind): void {
    const ctrl = this.form.controls.case_id;
    if (kind === 'procedural') ctrl.addValidators(Validators.required);
    else ctrl.removeValidators(Validators.required);
    ctrl.updateValueAndValidity();
  }

  private patch(d: Deadline): void {
    this.form.patchValue({
      kind: d.kind,
      description: d.description,
      due_date: d.due_date,
      case_id: d.case_id ?? '',
      assignee_id: d.assignee_id ?? '',
      status: d.status,
      notes: d.notes ?? '',
    });
  }

  private toInput(): DeadlineInput {
    const v = this.form.getRawValue();
    const blank = (s: string) => (s.trim() === '' ? null : s.trim());
    return {
      kind: v.kind,
      description: v.description.trim(),
      due_date: v.due_date,
      case_id: blank(v.case_id),
      assignee_id: blank(v.assignee_id),
      status: v.status,
      notes: blank(v.notes),
    };
  }

  private showServerError(e: ApiError): void {
    let placed = false;
    for (const d of e.details ?? []) {
      const ctrl = this.form.get(d.path);
      if (ctrl) { ctrl.setErrors({ server: d.message }); ctrl.markAsTouched(); placed = true; }
    }
    if (!placed) this.formError.set(e.message);
  }
}
