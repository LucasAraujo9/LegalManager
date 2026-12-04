-- =====================================================================
-- 0001_base.sql — Base multiescritório: offices, profiles, audit_logs
-- Execute no Supabase: SQL Editor > New query > colar > Run.
-- É idempotente nas partes seguras, mas pensada para rodar UMA vez.
-- =====================================================================

-- ---------- Função genérica de updated_at ----------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------- offices ----------
create table public.offices (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(trim(name)) > 0),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz
);

create trigger offices_set_updated_at
  before update on public.offices
  for each row execute function public.set_updated_at();

-- ---------- profiles (1:1 com auth.users) ----------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  office_id   uuid not null references public.offices (id),
  full_name   text not null default '',
  oab_number  text,
  role        text not null default 'lawyer' check (role in ('admin', 'lawyer', 'assistant')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz
);

create index profiles_office_id_idx on public.profiles (office_id);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------- Funções auxiliares para RLS ----------
-- SECURITY DEFINER: leem profiles sem recursão de RLS.
create or replace function public.current_office_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select office_id from public.profiles where id = auth.uid() and deleted_at is null
$$;

create or replace function public.is_office_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select role = 'admin' from public.profiles where id = auth.uid() and deleted_at is null),
    false
  )
$$;

revoke all on function public.current_office_id() from public, anon;
revoke all on function public.is_office_admin() from public, anon;
grant execute on function public.current_office_id() to authenticated;
grant execute on function public.is_office_admin() to authenticated;

-- ---------- Novo usuário => cria escritório + perfil (admin) ----------
-- Fase atual: um escritório por usuário cadastrado. Para ter vários usuários
-- no MESMO escritório, o fluxo de convite será tratado numa migration futura.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_office_id uuid;
  display_name  text;
begin
  display_name := coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1));

  insert into public.offices (name)
  values ('Escritório de ' || display_name)
  returning id into new_office_id;

  insert into public.profiles (id, office_id, full_name, role)
  values (new.id, new_office_id, display_name, 'admin');

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- audit_logs (somente inserção) ----------
create table public.audit_logs (
  id           uuid primary key default gen_random_uuid(),
  office_id    uuid not null references public.offices (id),
  user_id      uuid references auth.users (id) on delete set null,
  action       text not null,                 -- ex.: 'client.create', 'document.delete'
  entity_type  text not null,
  entity_id    uuid,
  changes      jsonb,
  created_at   timestamptz not null default now()
);

create index audit_logs_office_created_idx on public.audit_logs (office_id, created_at desc);
create index audit_logs_entity_idx on public.audit_logs (entity_type, entity_id);

-- ---------- RLS ----------
alter table public.offices    enable row level security;
alter table public.profiles   enable row level security;
alter table public.audit_logs enable row level security;

-- offices: o usuário vê apenas o próprio escritório
create policy offices_select on public.offices
  for select to authenticated
  using (id = public.current_office_id());

-- profiles: vê colegas do mesmo escritório; edita só o próprio perfil
create policy profiles_select on public.profiles
  for select to authenticated
  using (office_id = public.current_office_id());

create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid() and office_id = public.current_office_id());

-- Impede escalada de privilégio: só estas colunas podem ser alteradas pelo usuário.
revoke update on public.profiles from authenticated;
grant update (full_name, oab_number) on public.profiles to authenticated;

-- audit_logs: admins leem; qualquer usuário do escritório insere registros em seu nome. Sem update/delete.
create policy audit_logs_select_admin on public.audit_logs
  for select to authenticated
  using (office_id = public.current_office_id() and public.is_office_admin());

create policy audit_logs_insert on public.audit_logs
  for insert to authenticated
  with check (office_id = public.current_office_id() and user_id = auth.uid());

revoke update, delete on public.audit_logs from authenticated;
