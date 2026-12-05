# legal-manager-api

API REST em TypeScript — Cloudflare Workers + Hono.

## Comandos
```
npm install --legacy-peer-deps
npm run dev        # wrangler dev em http://localhost:8787
npm test           # vitest
npm run typecheck
npm run deploy     # wrangler deploy (exige login no Cloudflare)
```

## Configuração
- Variáveis públicas: `wrangler.jsonc` (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `ALLOWED_ORIGINS`).
- Desenvolvimento local: copie `.dev.vars.example` para `.dev.vars`.
- Segredos: `wrangler secret put SUPABASE_JWT_SECRET` (somente se o projeto Supabase usar chave HS256 legada;
  sem ele, o JWT é validado via JWKS do projeto).
- Autenticação própria (feat-1): defina `SUPABASE_SERVICE_ROLE_KEY` e `AUTH_JWT_SECRET` (veja `.dev.vars.example`).
  Em produção: `npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY --env production` e o mesmo para `AUTH_JWT_SECRET`.
- A `service_role` é usada **somente** em `createServiceClient` (módulo de auth: tabelas `users` e `refresh_tokens`).
  Os módulos de negócio continuam usando o cliente do usuário (RLS). Nunca vai ao frontend.

## Autenticação própria (feat-1)
Independente do Supabase Auth, que continua valendo para as rotas atuais até a virada (feat-5).
- `POST /api/v1/auth/login` → `access_token` (15 min) + `refresh_token` (30 dias, uso único, rotativo).
- `POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me`, `POST /api/v1/auth/change-password`.
- Senha: PBKDF2-SHA256 (100 mil iterações, limite do Workers), mínimo de 10 caracteres com letra e número.
- Bloqueio de 15 min após 5 senhas erradas; reuso de refresh token revogado encerra todas as sessões do usuário.
- `me` e `change-password` só aceitam o token **próprio**; as rotas de negócio ainda só aceitam o do Supabase.

### Isolamento por escritório (feat-2)
Todas as rotas de negócio (clientes, processos, movimentações, tarefas, prazos, documentos, dashboard,
configurações, profiles) exigem o token **próprio** e acessam o banco com a `service_role`, que ignora o RLS.
Por isso o isolamento é garantido na API, em um único lugar: `src/lib/office-scope.ts`.
- `select/update/delete` sempre filtram por `office_id` do token; `insert` grava `office_id` e `created_by` do token,
  sobrescrevendo o que vier do chamador. Os repositórios só recebem o `OfficeScope`, nunca o cliente cru.
- `src/lib/office-scope.test.ts` executa todos os métodos de todos os repositórios e quebra se alguma consulta ficar sem escopo.
- Membros e responsáveis agora vêm da tabela `users` (migration `0005`), não mais de `profiles`.
- O token vale por 15 min: um usuário desativado pode continuar usando o token já emitido até ele expirar.
- **Não faça deploy da feat-2 antes da feat-4** (o frontend ainda faz login no Supabase e quebraria).

### Gestão de membros (feat-3)
Rotas `/api/v1/members`, **somente para admin** (o cargo é conferido no banco a cada chamada, não no token):
| Método | Rota | O que faz |
|---|---|---|
| GET | `/members` | lista membros do escritório, inclusive desativados |
| POST | `/members` | cria membro com `temporary_password` (ele troca no 1º acesso) |
| PATCH | `/members/:id` | nome, OAB e cargo |
| POST | `/members/:id/deactivate` / `reactivate` | desativa (encerra as sessões) / reativa |
| POST | `/members/:id/reset-password` | senha temporária (esqueci a senha); encerra sessões e destrava a conta |

Regras: ninguém desativa nem muda o próprio cargo; o escritório sempre mantém ao menos um admin ativo;
o admin troca a própria senha em `/auth/change-password`. Senhas nunca vão para a auditoria (`audit_logs`).
Limite conhecido: `must_change_password` é só um aviso na resposta do login; a tela da feat-4 deve forçar a troca.
Não há migration nova na feat-3.

### Criar o primeiro usuário (até existir a tela de membros)
1. `node scripts/hash-password.ts` (pede a senha sem mostrar) e copie o hash impresso.
2. No SQL Editor do Supabase, após rodar a migration 0004 (veja `database/README.md`).

## Rotas
| Método | Rota | Auth |
|---|---|---|
| GET | `/health` | pública |
| GET | `/api/v1/me` | JWT Supabase |
| GET | `/api/v1/clients?search=&status=&page=&pageSize=` | JWT (busca por nome, CPF ou CNPJ) |
| POST | `/api/v1/clients` | JWT |
| GET / PATCH / DELETE | `/api/v1/clients/:id` | JWT (DELETE = soft delete; 409 se houver processos) |

Erros seguem `{ "error": { "code", "message", "details?" } }`.
