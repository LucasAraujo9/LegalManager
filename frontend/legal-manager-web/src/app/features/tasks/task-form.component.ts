import { Component, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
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
import { Client } from '../../core/models/client.models';
import {
  TASK_PRIORITIES, TASK_PRIORITY_LABEL, TASK_STATUSES, TASK_STATUS_LABEL, Task, TaskInput, TaskPriority, TaskStatus,
} from '../../core/models/task.models';
import { AuthService } from '../../core/services/auth.service';
import { CasesApiService } from '../../core/services/cases-api.service';
import { ClientsApiService } from '../../core/services/clients-api.service';
import { TasksApiService } from '../../core/services/tasks-api.service';

/** Data de conclusão não pode ser anterior à de início. */
function datesValidator(group: AbstractControl): ValidationErrors | null {
  const start = group.get('start_date')?.value as string;
  const due = group.get('due_date')?.value as string;
  return start && due && due < start ? { dates: true } : null;
}

@Component({
  selector: 'app-task-form',
  imports: [ReactiveFormsModule, RouterLink, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatSelectModule],
  templateUrl: './task-form.component.html',
  styleUrl: './task-form.component.scss',
})
export class TaskFormComponent {
  private readonly tasksApi = inject(TasksApiService);
  private readonly casesApi = inject(CasesApiService);
  private readonly clientsApi = inject(ClientsApiService);
  private readonly router = inject(Router);
  private readonly snack = inject(MatSnackBar);
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly route = inject(ActivatedRoute);

  protected readonly id = this.route.snapshot.paramMap.get('id');
  protected readonly isEdit = this.id !== null;

  protected readonly statuses = TASK_STATUSES;
  protected readonly statusLabel = TASK_STATUS_LABEL;
  protected readonly priorities = TASK_PRIORITIES;
  protected readonly priorityLabel = TASK_PRIORITY_LABEL;

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly formError = signal<string | null>(null);
  protected readonly clients = signal<Client[]>([]);
  protected readonly cases = signal<LegalCase[]>([]);
  protected readonly profiles = signal<Profile[]>([]);

  protected readonly form = this.fb.group(
    {
      title: ['', [Validators.required, Validators.maxLength(300)]],
      description: ['', Validators.maxLength(5000)],
      priority: this.fb.control<TaskPriority>('medium'),
      status: this.fb.control<TaskStatus>('pending'),
      assignee_id: [''],
      client_id: [''],
      case_id: [''],
      start_date: [''],
      due_date: [''],
    },
    { validators: datesValidator },
  );

  constructor() {
    forkJoin({
      clients: this.clientsApi.list({ search: '', status: 'active', page: 1, pageSize: 100 }),
      cases: this.casesApi.list({ search: '', status: '', page: 1, pageSize: 100 }),
      profiles: this.casesApi.profiles(),
      current: this.id ? this.tasksApi.get(this.id) : [null],
    }).subscribe({
      next: ({ clients, cases, profiles, current }) => {
        const clientItems = [...clients.items];
        const caseItems = [...cases.items];
        this.profiles.set(profiles);
        if (current) {
          // vínculos podem apontar para registros fora das listas carregadas (cliente inativo, etc.)
          if (current.client_id && !clientItems.some((c) => c.id === current.client_id)) {
            clientItems.push({ id: current.client_id, name: current.client_name ?? 'Cliente' } as Client);
          }
          if (current.case_id && !caseItems.some((c) => c.id === current.case_id)) {
            caseItems.push({ id: current.case_id, client_id: current.client_id ?? '', title: current.case_title ?? 'Processo' } as LegalCase);
          }
          this.patch(current);
        } else {
          const me = this.auth.session()?.user.id;
          if (me && profiles.some((p) => p.id === me)) this.form.controls.assignee_id.setValue(me);
        }
        this.clients.set(clientItems);
        this.cases.set(caseItems);
        this.loading.set(false);
      },
      error: (e: ApiError) => { this.loadError.set(e.message); this.loading.set(false); },
    });
  }

  /** Processos exibidos: só os do cliente escolhido (ou todos, se nenhum cliente). */
  protected visibleCases(): LegalCase[] {
    const clientId = this.form.controls.client_id.value;
    return clientId ? this.cases().filter((c) => c.client_id === clientId) : this.cases();
  }

  protected onClientChange(): void {
    const caseId = this.form.controls.case_id.value;
    const selected = this.cases().find((c) => c.id === caseId);
    if (selected && selected.client_id !== this.form.controls.client_id.value) this.form.controls.case_id.setValue('');
  }

  /** Escolher um processo preenche o cliente dele. */
  protected onCaseChange(): void {
    const selected = this.cases().find((c) => c.id === this.form.controls.case_id.value);
    if (selected?.client_id) this.form.controls.client_id.setValue(selected.client_id);
  }

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    this.formError.set(null);
    const input = this.toInput();
    const request = this.id ? this.tasksApi.update(this.id, input) : this.tasksApi.create(input);
    request.subscribe({
      next: () => {
        this.snack.open(this.id ? 'Tarefa atualizada.' : 'Tarefa criada.', 'OK', { duration: 3000 });
        void this.router.navigate(['/tarefas']);
      },
      error: (e: ApiError) => { this.saving.set(false); this.showServerError(e); },
    });
  }

  private patch(t: Task): void {
    this.form.patchValue({
      title: t.title,
      description: t.description ?? '',
      priority: t.priority,
      status: t.status,
      assignee_id: t.assignee_id ?? '',
      client_id: t.client_id ?? '',
      case_id: t.case_id ?? '',
      start_date: t.start_date ?? '',
      due_date: t.due_date ?? '',
    });
  }

  private toInput(): TaskInput {
    const v = this.form.getRawValue();
    const blank = (s: string) => (s.trim() === '' ? null : s.trim());
    return {
      title: v.title.trim(),
      description: blank(v.description),
      priority: v.priority,
      status: v.status,
      assignee_id: blank(v.assignee_id),
      client_id: blank(v.client_id),
      case_id: blank(v.case_id),
      start_date: blank(v.start_date),
      due_date: blank(v.due_date),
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
