-- =====================================================================
-- 0002_core_modules.sql — clients, legal_cases, case_movements, tasks,
-- deadlines, documents (+ bucket privado do Storage) e RLS.
-- Pré-requisito: 0001_base.sql já aplicada.
-- Execute no Supabase: SQL Editor > New query > colar > Run (uma vez).
--
-- Convenções:
--  * Toda tabela tem office_id (default = escritório do usuário), created_by,
--    created_at, updated_at e deleted_at (soft delete: a API filtra deleted_at is null).
--  * O RLS NÃO filtra deleted_at de propósito: filtrar no SELECT quebra o soft delete (UPDATE).
--  * FKs compostas (office_id, id) impedem referenciar registros de OUTRO escritório.
--  * Prazos processuais NÃO são calculados automaticamente (regra de negócio do projeto).
-- =====================================================================

-- ---------- clients ----------
create table public.clients (
  id           uuid primary key default gen_random_uuid(),
  office_id    uuid not null default public.current_office_id() references public.offices (id),
  person_type  text not null check (person_type in ('fisica', 'juridica')),
  name         text not null check (length(trim(name)) > 0),   -- nome completo ou razão social
  document     text check (document ~ '^([0-9A-Z]{11}|[0-9A-Z]{14})$'), -- CPF/CNPJ sem máscara (CNPJ pode ser alfanumérico)
  email        text,
  phone        text,
  address      jsonb,
  notes        text,
  status       text not null default 'active' check (status in ('active', 'inactive')),
  created_by   uuid default auth.uid() references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  deleted_at   timestamptz,
  unique (office_id, id),
  check (document is null
         or (person_type = 'fisica' and length(document) = 11)
         or (person_type = 'juridica' and length(document) = 14))
);
create unique index clients_office_document_uq on public.clients (office_id, document)
  where document is not null and deleted_at is null;
create index clients_office_name_idx on public.clients (office_id, lower(name));

-- ---------- legal_cases ----------
create table public.legal_cases (
  id                uuid primary key default gen_random_uuid(),
  office_id         uuid not null default public.current_office_id() references public.offices (id),
  client_id         uuid not null,
  cnj_number        text check (cnj_number ~ '^\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}$'), -- opcional: nem todo processo tem número ainda
  title             text not null check (length(trim(title)) > 0),
  court             text,          -- tribunal
  instance          text,          -- instância
  court_division    text,          -- vara
  district          text,          -- comarca
  legal_area        text,
  case_class        text,          -- classe processual
  subject           text,          -- assunto
  opposing_party    text,
  responsible_id    uuid references public.profiles (id),
  distribution_date date,
  status            text not null default 'active' check (status in ('active', 'suspended', 'closed', 'archived')),
  notes             text,
  created_by        uuid default auth.uid() references auth.users (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  unique (office_id, id),
  foreign key (office_id, client_id) references public.clients (office_id, id)
);
create unique index legal_cases_office_cnj_uq on public.legal_cases (office_id, cnj_number)
  where cnj_number is not null and deleted_at is null;
create index legal_cases_client_idx on public.legal_cases (client_id);
create index legal_cases_office_status_idx on public.legal_cases (office_id, status);
create index legal_cases_responsible_idx on public.legal_cases (responsible_id);

-- ---------- case_movements ----------
create table public.case_movements (
  id             uuid primary key default gen_random_uuid(),
  office_id      uuid not null default public.current_office_id() references public.offices (id),
  case_id        uuid not null,
  movement_date  timestamptz not null,
  description    text not null check (length(trim(description)) > 0),
  source         text not null default 'manual' check (source in ('manual', 'integration')),
  provider       text,   -- ex.: 'jusbrasil' (somente quando source = 'integration')
  external_id    text,   -- id da movimentação no provedor
  created_by     uuid default auth.uid() references auth.users (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  deleted_at     timestamptz,
  unique (office_id, id),
  foreign key (office_id, case_id) references public.legal_cases (office_id, id),
  check ((source = 'integration') = (provider is not null))
);
-- Anti-duplicidade: (1) mesmo id externo do mesmo provedor; (2) mesma data + texto no mesmo processo.
create unique index case_movements_external_uq on public.case_movements (case_id, provider, external_id)
  where external_id is not null and deleted_at is null;
create unique index case_movements_content_uq on public.case_movements (case_id, movement_date, md5(description))
  where deleted_at is null;
create index case_movements_case_date_idx on public.case_movements (case_id, movement_date desc);

-- ---------- tasks ----------
create table public.tasks (
  id            uuid primary key default gen_random_uuid(),
  office_id     uuid not null default public.current_office_id() references public.offices (id),
  title         text not null check (length(trim(title)) > 0),
  description   text,
  priority      text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  status        text not null default 'pending' check (status in ('pending', 'in_progress', 'completed', 'cancelled')),
  assignee_id   uuid references public.profiles (id),
  client_id     uuid,
  case_id       uuid,
  start_date    date,
  due_date      date,
  completed_at  timestamptz,
  created_by    uuid default auth.uid() references auth.users (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz,
  unique (office_id, id),
  foreign key (office_id, client_id) references public.clients (office_id, id),
  foreign key (office_id, case_id) references public.legal_cases (office_id, id),
  check (due_date is null or start_date is null or due_date >= start_date)
);
create index tasks_office_status_idx on public.tasks (office_id, status);
create index tasks_assignee_idx on public.tasks (assignee_id);
create index tasks_due_idx on public.tasks (office_id, due_date);
create index tasks_case_idx on public.tasks (case_id);
create index tasks_client_idx on public.tasks (client_id);

-- ---------- deadlines ----------
create table public.deadlines (
  id            uuid primary key default gen_random_uuid(),
  office_id     uuid not null default public.current_office_id() references public.offices (id),
  kind          text not null check (kind in ('internal', 'procedural')),
  description   text not null check (length(trim(description)) > 0),
  due_date      date not null,   -- informada/validada pelo advogado; nunca calculada pelo sistema
  case_id       uuid,
  assignee_id   uuid references public.profiles (id),
  status        text not null default 'pending' check (status in ('pending', 'done')),
  completed_at  timestamptz,
  notes         text,
  created_by    uuid default auth.uid() references auth.users (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz,
  unique (office_id, id),
  foreign key (office_id, case_id) references public.legal_cases (office_id, id),
  check (kind = 'internal' or case_id is not null)   -- prazo processual exige processo
);
create index deadlines_office_due_idx on public.deadlines (office_id, due_date) where status = 'pending';
create index deadlines_case_idx on public.deadlines (case_id);
create index deadlines_assignee_idx on public.deadlines (assignee_id);

-- ---------- documents ----------
create table public.documents (
  id            uuid primary key default gen_random_uuid(),
  office_id     uuid not null default public.current_office_id() references public.offices (id),
  client_id     uuid,
  case_id       uuid,
  file_name     text not null,
  storage_path  text not null unique,   -- formato: <office_id>/<uuid>/<arquivo>
  mime_type     text,
  size_bytes    bigint check (size_bytes >= 0),
  created_by    uuid default auth.uid() references auth.users (id) on delete set null,
  created_at    timestamptz not null default now(),   -- data de envio
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz,
  unique (office_id, id),
  foreign key (office_id, client_id) references public.clients (office_id, id),
  foreign key (office_id, case_id) references public.legal_cases (office_id, id),
  check (client_id is not null or case_id is not null),
  check (storage_path like office_id::text || '/%')
);
create index documents_client_idx on public.documents (client_id);
create index documents_case_idx on public.documents (case_id);
create index documents_office_created_idx on public.documents (office_id, created_at desc);

-- ---------- updated_at + RLS (padrão para as 6 tabelas) ----------
do $$
declare
  t text;
begin
  foreach t in array array['clients', 'legal_cases', 'case_movements', 'tasks', 'deadlines', 'documents']
  loop
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
                   t || '_set_updated_at', t);

    execute format('alter table public.%I enable row level security', t);

    execute format('create policy %I on public.%I for select to authenticated using (office_id = public.current_office_id())',
                   t || '_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (office_id = public.current_office_id())',
                   t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (office_id = public.current_office_id()) with check (office_id = public.current_office_id())',
                   t || '_update', t);
    -- Exclusão física só para admin; o uso normal é soft delete (UPDATE deleted_at).
    execute format('create policy %I on public.%I for delete to authenticated using (office_id = public.current_office_id() and public.is_office_admin())',
                   t || '_delete', t);
  end loop;
end $$;

-- ---------- Storage: bucket privado "documents" ----------
insert into storage.buckets (id, name, public, file_size_limit)
values ('documents', 'documents', false, 10485760)   -- 10 MB por arquivo (ajustável; free tier: 1 GB no total)
on conflict (id) do nothing;

-- Caminho obrigatório: <office_id>/...  — o usuário só acessa a pasta do próprio escritório.
create policy documents_storage_select on storage.objects
  for select to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = public.current_office_id()::text);

create policy documents_storage_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'documents' and (storage.foldername(name))[1] = public.current_office_id()::text);

-- Apagar arquivo: admin do escritório ou quem enviou.
create policy documents_storage_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'documents'
    and (storage.foldername(name))[1] = public.current_office_id()::text
    and (public.is_office_admin() or owner_id = auth.uid()::text)
  );
