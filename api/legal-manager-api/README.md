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
- A chave `service_role` **não** é usada nesta fase e nunca deve ir ao frontend.

## Rotas
| Método | Rota | Auth |
|---|---|---|
| GET | `/health` | pública |
| GET | `/api/v1/me` | JWT Supabase |
| GET | `/api/v1/clients?search=&status=&page=&pageSize=` | JWT (busca por nome, CPF ou CNPJ) |
| POST | `/api/v1/clients` | JWT |
| GET / PATCH / DELETE | `/api/v1/clients/:id` | JWT (DELETE = soft delete; 409 se houver processos) |

Erros seguem `{ "error": { "code", "message", "details?" } }`.
