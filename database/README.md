# database

Migrations SQL versionadas, aplicadas **manualmente** no SQL Editor do Supabase, em ordem numérica.

| Arquivo | Conteúdo |
|---|---|
| `migrations/0001_base.sql` | `offices`, `profiles`, `audit_logs`, funções de RLS, gatilho de novo usuário |

| `migrations/0002_core_modules.sql` | `clients`, `legal_cases`, `case_movements`, `tasks`, `deadlines`, `documents`, bucket `documents`, RLS |

| `migrations/0003_grants.sql` | GRANTs de tabela para `authenticated` (necessário em projetos Supabase novos) |

| `migrations/0004_users_auth.sql` | Autenticação própria (feat-1): enum `user_role`, `users`, `refresh_tokens`. Só a API (service_role) acessa; nada existente é alterado |

| `migrations/0005_users_as_owner_of_records.sql` | feat-2: copia `profiles` para `users` (mesmo id, senha inválida até ser definida) e aponta `created_by`, `responsible_id`, `assignee_id` e `audit_logs.user_id` para `users`. Transação única; para se houver e-mail duplicado |

| `migrations/0006_service_role_grants.sql` | feat-2: GRANTs das tabelas de negócio para `service_role` (a API passou a usá-la; sem isto dá 403 "Acesso negado.") |

### Criar o primeiro usuário da autenticação própria (feat-1)
Gere o hash com `node scripts/hash-password.ts` (na pasta `api/legal-manager-api`) e rode:
```sql
insert into public.users (office_id, email, full_name, role, password_hash)
values (
  (select id from public.offices order by created_at limit 1),  -- confira o escritório certo
  'seu@email.com', 'Seu Nome', 'admin',
  'COLE-AQUI-O-HASH-GERADO'
);
```
O e-mail deve estar em minúsculas. Há um único projeto Supabase (local e produção): a migration só adiciona tabelas novas e esse usuário não afeta o login atual.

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
