import { Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { DashboardStat } from '../../core/models/dashboard.models';

@Component({
  selector: 'app-stat-card',
  imports: [MatIconModule],
  template: `
    <div class="lm-card card" [class]="'tone-' + stat().tone">
      <div class="icon"><mat-icon class="material-icons-outlined">{{ stat().icon }}</mat-icon></div>
      <div class="body">
        <span class="label">{{ stat().label }}</span>
        <strong class="value">{{ stat().value }}</strong>
        @if (stat().hint) {
          <span class="hint">{{ stat().hint }}</span>
        }
      </div>
    </div>
  `,
  styles: `
    .card { display: flex; gap: 16px; align-items: center; height: 100%; }
    .icon {
      width: 48px; height: 48px; border-radius: 12px; flex: none;
      display: grid; place-items: center;
      color: var(--tone); background: color-mix(in srgb, var(--tone) 14%, transparent);
    }
    .body { display: flex; flex-direction: column; min-width: 0; }
    .label { color: var(--lm-muted); font-size: 0.82rem; }
    .value { font-size: 1.75rem; font-weight: 700; line-height: 1.2; }
    .hint { color: var(--lm-muted); font-size: 0.72rem; }
    .tone-primary { --tone: var(--lm-primary); }
    .tone-success { --tone: var(--lm-success); }
    .tone-warning { --tone: var(--lm-warning); }
    .tone-danger { --tone: var(--lm-danger); }
    .tone-neutral { --tone: var(--lm-muted); }
  `,
})
export class StatCardComponent {
  readonly stat = input.required<DashboardStat>();
}
