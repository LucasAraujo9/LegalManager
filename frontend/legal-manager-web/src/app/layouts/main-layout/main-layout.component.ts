import { Component, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { HeaderComponent } from './header/header.component';
import { SidebarComponent } from './sidebar/sidebar.component';

@Component({
  selector: 'app-main-layout',
  imports: [RouterOutlet, HeaderComponent, SidebarComponent],
  template: `
    <aside class="sidebar" [class.open]="menuOpen()">
      <app-sidebar (navigated)="menuOpen.set(false)" />
    </aside>
    @if (menuOpen()) {
      <div class="backdrop" (click)="menuOpen.set(false)" aria-hidden="true"></div>
    }
    <div class="content">
      <app-header (menuToggle)="menuOpen.set(!menuOpen())" />
      <main class="main"><router-outlet /></main>
    </div>
  `,
  styles: `
    :host { display: block; min-height: 100vh; }
    .sidebar { position: fixed; inset: 0 auto 0 0; width: var(--lm-sidebar-w); z-index: 30; }
    .content { margin-left: var(--lm-sidebar-w); min-height: 100vh; display: flex; flex-direction: column; }
    .main { padding: 24px; flex: 1; width: 100%; max-width: 1400px; margin: 0 auto; }
    .backdrop { display: none; }
    app-header { position: sticky; top: 0; z-index: 20; }

    @media (max-width: 959px) {
      .sidebar { transform: translateX(-100%); transition: transform .2s ease; box-shadow: none; }
      .sidebar.open { transform: translateX(0); box-shadow: 0 10px 40px rgba(0, 0, 0, .3); }
      .content { margin-left: 0; }
      .backdrop { display: block; position: fixed; inset: 0; background: rgba(0, 0, 0, .45); z-index: 25; }
      .main { padding: 16px; }
    }
  `,
})
export class MainLayoutComponent {
  readonly menuOpen = signal(false);
}
