import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ApiError } from '../../core/models/api-error';
import { ROLE_LABEL, SettingsApiService, SettingsData } from '../../core/services/settings-api.service';
import { ThemeService } from '../../core/services/theme.service';

@Component({
  selector: 'app-settings',
  imports: [ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule],
  templateUrl: './settings.component.html',
  styleUrl: './settings.component.scss',
})
export class SettingsComponent {
  private readonly api = inject(SettingsApiService);
  private readonly snack = inject(MatSnackBar);
  private readonly fb = inject(FormBuilder).nonNullable;
  protected readonly theme = inject(ThemeService);
  protected readonly roleLabel = ROLE_LABEL;

  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly data = signal<SettingsData | null>(null);

  protected readonly form = this.fb.group({
    full_name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(150)]],
    oab_number: ['', Validators.maxLength(30)],
  });

  constructor() {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.api.get().subscribe({
      next: (d) => {
        this.data.set(d);
        this.form.reset({ full_name: d.profile.full_name, oab_number: d.profile.oab_number ?? '' });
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
    const v = this.form.getRawValue();
    this.saving.set(true);
    this.formError.set(null);
    this.api.updateProfile({ full_name: v.full_name.trim(), oab_number: v.oab_number.trim() || null }).subscribe({
      next: (p) => {
        this.saving.set(false);
        this.data.update((d) => (d ? { ...d, profile: p, members: d.members.map((m) => (m.id === p.id ? p : m)) } : d));
        this.form.markAsPristine();
        this.snack.open('Perfil atualizado.', 'OK', { duration: 3000 });
      },
      error: (e: ApiError) => {
        this.saving.set(false);
        this.formError.set(e.details?.[0]?.message ?? e.message);
      },
    });
  }
}
