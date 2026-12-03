import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/guards/auth.guard';
import { MainLayoutComponent } from './layouts/main-layout/main-layout.component';

export const routes: Routes = [
  {
    path: 'login',
    title: 'Entrar · LegalManager',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login.component').then(m => m.LoginComponent),
  },
  {
    path: '',
    component: MainLayoutComponent,
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: 'dashboard', title: 'Dashboard · LegalManager', loadComponent: () => import('./features/dashboard/dashboard.component').then(m => m.DashboardComponent) },
      { path: 'processos', title: 'Processos · LegalManager', loadComponent: () => import('./features/processes/processes.component').then(m => m.ProcessesComponent) },
      { path: 'processos/novo', title: 'Novo processo · LegalManager', loadComponent: () => import('./features/processes/process-form.component').then(m => m.ProcessFormComponent) },
      { path: 'processos/:id', title: 'Editar processo · LegalManager', loadComponent: () => import('./features/processes/process-form.component').then(m => m.ProcessFormComponent) },
      { path: 'clientes', title: 'Clientes · LegalManager', loadComponent: () => import('./features/clients/clients.component').then(m => m.ClientsComponent) },
      { path: 'clientes/novo', title: 'Novo cliente · LegalManager', loadComponent: () => import('./features/clients/client-form.component').then(m => m.ClientFormComponent) },
      { path: 'clientes/:id', title: 'Editar cliente · LegalManager', loadComponent: () => import('./features/clients/client-form.component').then(m => m.ClientFormComponent) },
      { path: 'tarefas', title: 'Tarefas · LegalManager', loadComponent: () => import('./features/tasks/tasks.component').then(m => m.TasksComponent) },
      { path: 'tarefas/novo', title: 'Nova tarefa · LegalManager', loadComponent: () => import('./features/tasks/task-form.component').then(m => m.TaskFormComponent) },
      { path: 'tarefas/:id', title: 'Editar tarefa · LegalManager', loadComponent: () => import('./features/tasks/task-form.component').then(m => m.TaskFormComponent) },
      { path: 'prazos', title: 'Prazos · LegalManager', loadComponent: () => import('./features/deadlines/deadlines.component').then(m => m.DeadlinesComponent) },
      { path: 'prazos/novo', title: 'Novo prazo · LegalManager', loadComponent: () => import('./features/deadlines/deadline-form.component').then(m => m.DeadlineFormComponent) },
      { path: 'prazos/:id', title: 'Editar prazo · LegalManager', loadComponent: () => import('./features/deadlines/deadline-form.component').then(m => m.DeadlineFormComponent) },
      { path: 'documentos', title: 'Documentos · LegalManager', loadComponent: () => import('./features/documents/documents.component').then(m => m.DocumentsComponent) },
      { path: 'configuracoes', title: 'Configurações · LegalManager', loadComponent: () => import('./features/settings/settings.component').then(m => m.SettingsComponent) },
    ],
  },
  { path: '**', redirectTo: 'dashboard' },
];
