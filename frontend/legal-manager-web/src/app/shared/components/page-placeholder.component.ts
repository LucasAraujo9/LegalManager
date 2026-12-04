import { Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

/** Página inicial de módulo ainda não implementado (estado vazio). */
@Component({
  selector: 'app-page-placeholder',
  imports: [MatIconModule],
  template: `
    <header class="head">
      <h1 class="lm-page-title">{{ title() }}</h1>
      <p class="lm-page-subtitle">{{ subtitle() }}</p>
    </header>
    <section class="lm-card empty">
      <mat-icon class="material-icons-outlined">{{ icon() }}</mat-icon>
      <h2>Módulo em construção</h2>
      <p>Esta página será implementada nas próximas entregas.</p>
    </section>
  `,
  styles: `
    .head { margin-bottom: 24px; }
    .empty { display: flex; flex-direction: column; align-items: center; text-align: center; padding: 64px 20px; gap: 8px; }
    .empty mat-icon { font-size: 48px; width: 48px; height: 48px; color: var(--lm-primary); }
    .empty h2 { font-size: 1.1rem; }
    .empty p { color: var(--lm-muted); }
  `,
})
export class PagePlaceholderComponent {
  readonly title = input.required<string>();
  readonly subtitle = input<string>('');
  readonly icon = input<string>('construction');
}
