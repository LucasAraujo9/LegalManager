import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

// Atenção: inject() só funciona de forma síncrona. Por isso as dependências
// são obtidas ANTES de qualquer await.

/** Bloqueia rotas privadas para quem não está logado. (A API valida o JWT de novo: isto é só UX.) */
export const authGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.ready;
  return auth.session() ? true : router.createUrlTree(['/login']);
};

/** Quem já está logado não precisa ver a tela de login. */
export const guestGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.ready;
  return auth.session() ? router.createUrlTree(['/dashboard']) : true;
};
