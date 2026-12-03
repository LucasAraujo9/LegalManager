import { Injectable, computed, signal } from '@angular/core';
import { createClient, type Session } from '@supabase/supabase-js';
import { APP_CONFIG } from '../config/app-config';

/** Autenticação via Supabase Auth. O JWT é enviado à API pelo interceptor. */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly supabase = createClient(APP_CONFIG.supabaseUrl, APP_CONFIG.supabaseAnonKey);
  private readonly _session = signal<Session | null>(null);

  readonly session = this._session.asReadonly();
  readonly email = computed(() => this._session()?.user.email ?? null);
  /** Resolve quando a sessão salva (se houver) já foi carregada. Usado pelo guard. */
  readonly ready: Promise<void>;

  constructor() {
    this.ready = this.supabase.auth.getSession().then(({ data }) => this._session.set(data.session));
    this.supabase.auth.onAuthStateChange((_event, session) => this._session.set(session));
  }

  /** Retorna mensagem de erro amigável, ou null em caso de sucesso. */
  async signIn(email: string, password: string): Promise<string | null> {
    const { error } = await this.supabase.auth.signInWithPassword({ email, password });
    if (!error) return null;
    return error.status === 400 ? 'E-mail ou senha incorretos.' : 'Não foi possível entrar. Tente novamente.';
  }

  async signOut(): Promise<void> {
    await this.supabase.auth.signOut();
  }

  /** Token atual (o Supabase renova automaticamente se estiver expirando). */
  async getAccessToken(): Promise<string | null> {
    const { data } = await this.supabase.auth.getSession();
    return data.session?.access_token ?? null;
  }
}
