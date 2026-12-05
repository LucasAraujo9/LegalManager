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
