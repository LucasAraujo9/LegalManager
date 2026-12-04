-- =====================================================================
-- 0003_grants.sql — Permissões de tabela para o papel "authenticated" (usuário logado).
--
-- Por quê: em projetos Supabase novos, tabelas criadas pelo SQL Editor podem NÃO vir
-- liberadas para a Data API. Sem GRANT, o PostgREST responde "permission denied" (42501)
-- antes mesmo de o RLS ser avaliado. O RLS continua sendo quem restringe as LINHAS.
--
-- Seguro rodar mais de uma vez. Execute no SQL Editor (New query > colar > Run).
-- Regra para migrations futuras: toda tabela nova deve trazer seus próprios GRANTs.
-- =====================================================================

grant usage on schema public to authenticated;

-- Somente leitura (escrita só via gatilhos/funções do banco)
grant select on public.offices  to authenticated;
grant select on public.profiles to authenticated;
-- profiles: update apenas de full_name e oab_number (já concedido na 0001; repetido por segurança)
grant update (full_name, oab_number) on public.profiles to authenticated;

-- Auditoria: ler (RLS limita a admins) e inserir. Nunca alterar/apagar.
grant select, insert on public.audit_logs to authenticated;

-- Módulos: CRUD completo; o RLS restringe ao escritório do usuário (e delete físico só para admin).
grant select, insert, update, delete on
  public.clients,
  public.legal_cases,
  public.case_movements,
  public.tasks,
  public.deadlines,
  public.documents
to authenticated;

-- Conferência: deve listar as tabelas acima para "authenticated".
select table_name, string_agg(privilege_type, ', ' order by privilege_type) as privilegios
from information_schema.role_table_grants
where table_schema = 'public' and grantee = 'authenticated'
group by table_name
order by table_name;
