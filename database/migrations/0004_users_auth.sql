-- 0004_users_auth.sql
-- Autenticação própria (feat-1): usuários da aplicação e tokens de renovação.
--
-- IMPORTANTE
--  * Estas tabelas são acessadas SOMENTE pela API (Worker), com a chave service_role.
--  * RLS ligado e SEM políticas + revogação para anon/authenticated: o frontend e o PostgREST
--    com JWT de usuário nunca enxergam senhas nem tokens.
--  * Nada existente é alterado: `profiles` e o login do Supabase continuam funcionando
--    até a virada (feat-5), quando os usuários atuais serão recriados aqui.

-- ---------- Cargos (hierarquia: admin > lawyer > assistant) ----------
do $$
begin
  if not exists (select 1 from pg_type where typname = 'user_role' and typnamespace = 'public'::regnamespace) then
    create type public.user_role as enum ('admin', 'lawyer', 'assistant');
  end if;
end
$$;

-- ---------- users ----------
create table public.users (
  id                    uuid primary key default gen_random_uuid(),
  office_id             uuid not null references public.offices (id),
  email                 text not null,
  full_name             text not null,
  oab_number            text,
  role                  public.user_role not null default 'lawyer',
  password_hash         text not null,
  active                boolean not null default true,
  must_change_password  boolean not null default false,
  failed_attempts       integer not null default 0,
  locked_until          timestamptz,
  last_login_at         timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  deleted_at            timestamptz,
  constraint users_email_lowercase check (email = lower(btrim(email))),
  constraint users_email_format check (email like '%_@_%'),
  constraint users_full_name_not_blank check (btrim(full_name) <> ''),
  constraint users_office_id_id_key unique (office_id, id)
);

-- E-mail único entre usuários não excluídos.
create unique index users_email_active_uidx on public.users (email) where deleted_at is null;
create index users_office_id_idx on public.users (office_id);

create trigger users_set_updated_at
  before update on public.users
  for each row execute function public.set_updated_at();

-- ---------- refresh_tokens ----------
-- Guarda apenas o HASH (SHA-256) do token; o valor original só existe com o cliente.
create table public.refresh_tokens (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.users (id) on delete cascade,
  token_hash  text not null unique,
  expires_at  timestamptz not null,
  revoked_at  timestamptz,
  created_at  timestamptz not null default now()
);

create index refresh_tokens_user_id_idx on public.refresh_tokens (user_id);

-- ---------- Segurança ----------
alter table public.users enable row level security;
alter table public.refresh_tokens enable row level security;

revoke all on public.users from public, anon, authenticated;
revoke all on public.refresh_tokens from public, anon, authenticated;

grant select, insert, update, delete on public.users to service_role;
grant select, insert, update, delete on public.refresh_tokens to service_role;
