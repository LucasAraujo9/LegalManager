-- 0005_users_as_owner_of_records.sql
-- feat-2: os registros passam a apontar para `public.users` (autenticação própria) em vez de
-- `auth.users` / `public.profiles` (Supabase).
--
-- Pré-requisito: 0004 aplicada.
--
-- O QUE FAZ
--  1. Copia cada `profiles` para `users` MANTENDO O MESMO ID (e e-mail de auth.users). Esses usuários
--     ficam com senha inválida ('!sem-senha') e must_change_password = true: só conseguem entrar na
--     autenticação própria depois que o admin definir uma senha (feat-3) ou pela virada (feat-5).
--  2. Recria as chaves estrangeiras de autoria/responsável (created_by, responsible_id, assignee_id,
--     audit_logs.user_id) apontando para `users(id)`.
--  3. O gatilho de novo usuário do Supabase passa a criar também a linha em `users`, para que o login
--     antigo continue consistente até a virada.
--
-- COMPATIBILIDADE: como os ids são mantidos, a API ANTIGA (login Supabase) continua gravando
-- created_by = auth.uid() sem violar as novas chaves. Tudo roda em uma transação: se algo falhar,
-- nada é alterado.
--
-- ATENÇÃO: só rode se `users` não tiver e-mails já usados por outro id (o script avisa e para).
-- Usuário de teste criado na feat-1 com o MESMO e-mail do seu login atual precisa ser removido antes:
--   delete from public.users where email = 'seu@email.com';

begin;

-- ---------- 1) Backfill: profiles -> users (mesmo id) ----------
do $$
declare conflicts text;
begin
  select string_agg(u.email, ', ')
    into conflicts
    from public.users u
    join auth.users a on lower(btrim(a.email)) = u.email
    join public.profiles p on p.id = a.id
   where u.deleted_at is null and u.id <> p.id;

  if conflicts is not null then
    raise exception 'public.users já tem o(s) e-mail(s) % com id diferente do login atual. Remova esses usuários de teste e rode novamente.', conflicts;
  end if;
end
$$;

insert into public.users
  (id, office_id, email, full_name, oab_number, role, password_hash, active, must_change_password, created_at, deleted_at)
select
  p.id,
  p.office_id,
  lower(btrim(a.email)),
  coalesce(nullif(btrim(p.full_name), ''), split_part(a.email, '@', 1)),
  p.oab_number,
  p.role::public.user_role,
  '!sem-senha',          -- hash inválido de propósito: ninguém entra sem definir uma senha
  true,
  true,
  p.created_at,
  p.deleted_at
from public.profiles p
join auth.users a on a.id = p.id
where a.email is not null
on conflict (id) do nothing;

-- ---------- 2) Chaves estrangeiras -> users ----------
do $$
declare
  r record;
  c record;
begin
  for r in
    select * from (values
      ('clients',        'created_by',     'set null'),
      ('legal_cases',    'created_by',     'set null'),
      ('legal_cases',    'responsible_id', ''),
      ('case_movements', 'created_by',     'set null'),
      ('tasks',          'created_by',     'set null'),
      ('tasks',          'assignee_id',    ''),
      ('deadlines',      'created_by',     'set null'),
      ('deadlines',      'assignee_id',    ''),
      ('documents',      'created_by',     'set null'),
      ('audit_logs',     'user_id',        'set null')
    ) as t(tbl, col, on_del)
  loop
    -- remove FKs simples existentes nessa coluna (para auth.users ou profiles)
    for c in
      select con.conname
        from pg_constraint con
        join pg_attribute a on a.attrelid = con.conrelid and a.attnum = any (con.conkey)
       where con.contype = 'f'
         and array_length(con.conkey, 1) = 1
         and con.conrelid = format('public.%I', r.tbl)::regclass
         and a.attname = r.col
    loop
      execute format('alter table public.%I drop constraint %I', r.tbl, c.conname);
    end loop;

    execute format(
      'alter table public.%I add constraint %I foreign key (%I) references public.users (id)%s',
      r.tbl, r.tbl || '_' || r.col || '_fkey', r.col,
      case when r.on_del = '' then '' else ' on delete ' || r.on_del end
    );
  end loop;
end
$$;

-- ---------- 3) Gatilho de novo usuário (login Supabase) também cria a linha em users ----------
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

  insert into public.users (id, office_id, email, full_name, role, password_hash, must_change_password)
  values (new.id, new_office_id, lower(btrim(new.email)), display_name, 'admin', '!sem-senha', true)
  on conflict do nothing;

  return new;
end;
$$;

commit;
