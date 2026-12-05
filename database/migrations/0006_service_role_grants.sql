-- =====================================================================
-- 0006_service_role_grants.sql — feat-2: permissões das tabelas de negócio para o papel service_role.
--
-- Por quê: a 0003 liberou as tabelas só para "authenticated". Agora a API acessa o banco com a
-- service_role (que ignora o RLS, mas NÃO ignora GRANT). Sem isto, o PostgREST responde
-- "permission denied" (42501) e a API devolve 403 "Acesso negado.".
--
-- Seguro rodar mais de uma vez. O isolamento por escritório é feito na API (OfficeScope).
-- =====================================================================

grant usage on schema public to service_role;

grant select, insert, update, delete on
  public.offices,
  public.profiles,
  public.clients,
  public.legal_cases,
  public.case_movements,
  public.tasks,
  public.deadlines,
  public.documents
to service_role;

-- Auditoria: ler e inserir. Nunca alterar/apagar.
grant select, insert on public.audit_logs to service_role;

-- Conferência: deve listar as tabelas acima (e users/refresh_tokens, da 0004) para service_role.
select table_name, string_agg(privilege_type, ', ' order by privilege_type) as privilegios
from information_schema.role_table_grants
where table_schema = 'public' and grantee = 'service_role'
group by table_name
order by table_name;
