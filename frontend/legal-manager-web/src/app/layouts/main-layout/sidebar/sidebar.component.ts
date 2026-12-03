import { Component, output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';

interface NavItem {
  label: string;
  icon: string;
  route: string;
}

@Component({
  selector: 'app-sidebar',
  imports: [RouterLink, RouterLinkActive, MatIconModule],
  template: `
    <div class="brand">
      <span class="logo"><mat-icon class="material-icons-outlined">balance</mat-icon></span>
      <span class="name">LegalManager</span>
    </div>
    <nav aria-label="Navegação principal">
      @for (item of items; track item.route) {
        <a class="item" [routerLink]="item.route" routerLinkActive="active" (click)="navigated.emit()">
          <mat-icon class="material-icons-outlined">{{ item.icon }}</mat-icon>
          <span>{{ item.label }}</span>
        </a>
      }
    </nav>
  `,
  styles: `
    :host { display: flex; flex-direction: column; height: 100%; background: var(--lm-surface); border-right: 1px solid var(--lm-border); }
    .brand { display: flex; align-items: center; gap: 12px; height: var(--lm-header-h); padding: 0 20px; border-bottom: 1px solid var(--lm-border); }
    .logo { width: 36px; height: 36px; border-radius: 10px; display: grid; place-items: center; background: var(--lm-primary); color: var(--lm-primary-contrast); }
    .name { font-weight: 700; font-size: 1.1rem; letter-spacing: -0.01em; }
    nav { display: flex; flex-direction: column; gap: 4px; padding: 16px 12px; overflow-y: auto; }
    .item {
      display: flex; align-items: center; gap: 12px; padding: 10px 12px; border-radius: 10px;
      color: var(--lm-muted); font-weight: 500; font-size: 0.92rem; transition: background .15s, color .15s;
    }
    .item:hover { background: var(--lm-surface-2); color: var(--lm-text); }
    .item.active { background: var(--lm-primary-soft); color: var(--lm-primary); font-weight: 600; }
    .item:focus-visible { outline: 2px solid var(--lm-primary); outline-offset: 2px; }
  `,
})
export class SidebarComponent {
  readonly navigated = output<void>();

  readonly items: NavItem[] = [
    { label: 'Dashboard', icon: 'dashboard', route: '/dashboard' },
    { label: 'Processos', icon: 'gavel', route: '/processos' },
    { label: 'Clientes', icon: 'groups', route: '/clientes' },
    { label: 'Tarefas', icon: 'task_alt', route: '/tarefas' },
    { label: 'Prazos', icon: 'event', route: '/prazos' },
    { label: 'Documentos', icon: 'folder_open', route: '/documentos' },
    { label: 'Configurações', icon: 'settings', route: '/configuracoes' },
  ];
}
