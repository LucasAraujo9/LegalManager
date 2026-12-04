-- =====================================================================
-- Remove APENAS os dados criados por 0001_demo_data.sql (marcados com "[DEMO]" nas observações).
-- Dados que você cadastrou à mão (sem esse marcador) NÃO são tocados.
-- Atenção: é exclusão física e não tem volta.
-- Se você editou as observações de um registro demo e apagou o "[DEMO]", ele não será removido.
-- =====================================================================
delete from public.deadlines       where notes like '[DEMO]%';
delete from public.tasks          where description like '[DEMO]%';
delete from public.case_movements where description like '[DEMO]%';
delete from public.legal_cases where notes like '[DEMO]%';
delete from public.clients     where notes like '[DEMO]%';

select 'clientes restantes' as info, count(*) from public.clients
union all
select 'processos restantes', count(*) from public.legal_cases;
