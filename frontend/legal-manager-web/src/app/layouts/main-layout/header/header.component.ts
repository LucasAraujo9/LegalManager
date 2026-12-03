import { Component, computed, inject, output } from '@angular/core';
import { Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatTooltipModule } from '@angular/material/tooltip';
import { AuthService } from '../../../core/services/auth.service';
import { ThemeService } from '../../../core/services/theme.service';

@Component({
  selector: 'app-header',
  imports: [MatIconModule, MatButtonModule, MatTooltipModule],
  template: `
    <button mat-icon-button class="menu" aria-label="Abrir menu" (click)="menuToggle.emit()">
      <mat-icon class="material-icons-outlined">menu</mat-icon>
    </button>
    <div class="spacer"></div>
    <button
      mat-icon-button
      [matTooltip]="theme.isDark() ? 'Mudar para tema claro' : 'Mudar para tema escuro'"
      [attr.aria-label]="theme.isDark() ? 'Mudar para tema claro' : 'Mudar para tema escuro'"
      [attr.aria-pressed]="theme.isDark()"
      (click)="theme.toggle()"
    >
      <mat-icon class="material-icons-outlined">{{ theme.isDark() ? 'light_mode' : 'dark_mode' }}</mat-icon>
    </button>
    <div class="user">
      <span class="avatar">{{ initials() }}</span>
      <span class="who"><strong>{{ auth.email() }}</strong></span>
    </div>
    <button mat-icon-button matTooltip="Sair" aria-label="Sair" (click)="logout()">
      <mat-icon class="material-icons-outlined">logout</mat-icon>
    </button>
  `,
  styles: `
    :host {
      display: flex; align-items: center; gap: 8px; height: var(--lm-header-h); padding: 0 16px;
      background: var(--lm-surface); border-bottom: 1px solid var(--lm-border);
    }
    .spacer { flex: 1; }
    .menu { display: none; }
    .user { display: flex; align-items: center; gap: 10px; margin-left: 8px; }
    .avatar { width: 36px; height: 36px; border-radius: 50%; display: grid; place-items: center; font-weight: 600; font-size: 0.8rem; background: var(--lm-primary-soft); color: var(--lm-primary); }
    .who strong { font-size: 0.85rem; font-weight: 500; }
    @media (max-width: 959px) {
      .menu { display: inline-flex; }
      .who { display: none; }
    }
  `,
})
export class HeaderComponent {
  protected readonly theme = inject(ThemeService);
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly menuToggle = output<void>();

  protected readonly initials = computed(() => (this.auth.email() ?? '?').slice(0, 2).toUpperCase());

  protected async logout(): Promise<void> {
    await this.auth.signOut();
    await this.router.navigate(['/login']);
  }
}
