# database

Migrations SQL versionadas, aplicadas **manualmente** no SQL Editor do Supabase, em ordem numérica.

| Arquivo | Conteúdo |
|---|---|
| `migrations/0001_base.sql` | `offices`, `profiles`, `audit_logs`, funções de RLS, gatilho de novo usuário |

| `migrations/0002_core_modules.sql` | `clients`, `legal_cases`, `case_movements`, `tasks`, `deadlines`, `documents`, bucket `documents`, RLS |

| `migrations/0003_grants.sql` | GRANTs de tabela para `authenticated` (necessário em projetos Supabase novos) |

`notifications` e `integration_configurations` ficam para a fase de integrações (0003).

## Dados de demonstração
| Arquivo | Para quê |
|---|---|
| `seeds/0001_demo_data.sql` | 6 clientes e 6 processos FICTÍCIOS (marcados `[DEMO]`). Altere o e-mail no topo do script. |
| `seeds/0001_demo_cleanup.sql` | Remove só os registros `[DEMO]`. |

## Aplicar
1. Supabase Dashboard > **SQL Editor** > **New query**.
2. Cole o conteúdo do arquivo e clique em **Run**. Rode cada arquivo uma única vez.

## Recomendações no projeto Supabase
- **Authentication > Sign In / Providers > desative "Allow new users to sign up"** (uso por escritório único):
  crie os usuários em **Authentication > Users > Add user**. Cada novo usuário ganha um escritório próprio
  e perfil `admin` pelo gatilho `on_auth_user_created`.
- Mantenha o RLS ligado em toda tabela do schema `public`.

## Verificação rápida (após rodar 0001 e criar um usuário)
```sql
select id, full_name, role, office_id from public.profiles;
select tablename, rowsecurity from pg_tables where schemaname = 'public';
```
