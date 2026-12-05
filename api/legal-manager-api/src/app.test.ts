import { describe, expect, it } from 'vitest';
import { sign } from 'hono/jwt';
import { createApp } from './app';
import type { Env } from './lib/env';
import { signAccessToken } from './lib/local-jwt';

const env: Env = {
  SUPABASE_URL: 'https://proj.supabase.co',
  SUPABASE_ANON_KEY: 'anon',
  SUPABASE_JWT_SECRET: 'segredo-de-teste-com-tamanho-suficiente',
  ALLOWED_ORIGINS: 'http://localhost:4200',
};
const app = createApp();
const call = (path: string, init?: RequestInit) => app.request(path, init, env);

const now = () => Math.floor(Date.now() / 1000);
const token = (over: Record<string, unknown> = {}, secret = env.SUPABASE_JWT_SECRET as string) =>
  sign(
    {
      sub: 'user-1', email: 'a@b.com', role: 'authenticated', aud: 'authenticated',
      iss: 'https://proj.supabase.co/auth/v1', exp: now() + 600, ...over,
    },
    secret,
    'HS256',
  );

describe('API', () => {
  it('GET /health é público', async () => {
    const res = await call('/health');
    expect(res.status).toBe(200);
    expect((await res.json()) as { status: string }).toMatchObject({ status: 'ok' });
  });

  it('rota inexistente devolve 404 no formato padrão', async () => {
    const res = await call('/nada');
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ error: { code: 'not_found' } });
  });

  it('/api/v1/me sem token devolve 401', async () => {
    const res = await call('/api/v1/me');
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ error: { code: 'unauthorized' } });
  });

  it('/api/v1/me com token válido devolve o usuário', async () => {
    const res = await call('/api/v1/me', { headers: { Authorization: `Bearer ${await token()}` } });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ user: { id: 'user-1', email: 'a@b.com', role: 'authenticated' } });
  });

  it.each([
    ['expirado', { exp: now() - 10 }],
    ['audiência errada', { aud: 'outra' }],
    ['emissor errado', { iss: 'https://evil.example/auth/v1' }],
  ])('rejeita token %s', async (_n, over) => {
    const res = await call('/api/v1/me', { headers: { Authorization: `Bearer ${await token(over)}` } });
    expect(res.status).toBe(401);
  });

  it('rejeita token assinado com outro segredo', async () => {
    const t = await token({}, 'outro-segredo-completamente-diferente');
    const res = await call('/api/v1/me', { headers: { Authorization: `Bearer ${t}` } });
    expect(res.status).toBe(401);
  });

  it('/openapi.json e /docs ficam ocultos (404) quando ENABLE_DOCS não é "true"', async () => {
    expect((await call('/openapi.json')).status).toBe(404);
    expect((await call('/docs')).status).toBe(404);
  });

  it('com ENABLE_DOCS="true", serve o OpenAPI com os corpos gerados do zod e a página do Swagger', async () => {
    const res = await app.request('/openapi.json', undefined, { ...env, ENABLE_DOCS: 'true' });
    expect(res.status).toBe(200);
    const spec = (await res.json()) as {
      openapi: string;
      paths: Record<string, { post?: { requestBody: { content: { 'application/json': { schema: { properties: object } } } } } }>;
    };
    expect(spec.openapi).toBe('3.1.0');
    expect(Object.keys(spec.paths)).toContain('/api/v1/clients/{id}');
    expect(spec.paths['/api/v1/clients']?.post?.requestBody.content['application/json'].schema.properties).toHaveProperty('person_type');

    const ui = await app.request('/docs', undefined, { ...env, ENABLE_DOCS: 'true' });
    expect(ui.status).toBe(200);
    expect(await ui.text()).toContain('swagger-ui');
  });

  it('CORS só libera origens configuradas', async () => {
    const ok = await call('/health', { headers: { Origin: 'http://localhost:4200' } });
    expect(ok.headers.get('access-control-allow-origin')).toBe('http://localhost:4200');
    const bad = await call('/health', { headers: { Origin: 'https://evil.example' } });
    expect(bad.headers.get('access-control-allow-origin')).toBeNull();
  });
});

describe('API /auth (autenticação própria)', () => {
  const authEnv: Env = { ...env, AUTH_JWT_SECRET: 'segredo-de-teste-com-mais-de-32-caracteres!!', SUPABASE_SERVICE_ROLE_KEY: 'service' };
  const post = (path: string, body: unknown, e: Env = env, headers: Record<string, string> = {}) =>
    app.request(path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }, e);

  it('sem secrets configurados, login responde 503 e o resto da API segue normal', async () => {
    const res = await post('/api/v1/auth/login', { email: 'a@b.com', password: 'x' });
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ error: { code: 'auth_not_configured' } });
    expect((await call('/health')).status).toBe(200);
  });

  it('login valida o corpo (422) antes de tocar no banco', async () => {
    const res = await post('/api/v1/auth/login', { email: 'a@b.com' }, authEnv);
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({ error: { code: 'validation_error' } });
  });

  it('refresh e logout exigem refresh_token válido no formato (422)', async () => {
    expect((await post('/api/v1/auth/refresh', { refresh_token: 'curto' }, authEnv)).status).toBe(422);
    expect((await post('/api/v1/auth/logout', {}, authEnv)).status).toBe(422);
  });

  it('/auth/me e /auth/change-password exigem token próprio (401)', async () => {
    expect((await call('/api/v1/auth/me', undefined)).status).toBe(503);
    expect((await app.request('/api/v1/auth/me', undefined, authEnv)).status).toBe(401);
    expect((await post('/api/v1/auth/change-password', {}, authEnv)).status).toBe(401);
  });

  it('token do Supabase NÃO vale nas rotas próprias nem nas de negócio (feat-2)', async () => {
    const supa = await token();
    for (const path of ['/api/v1/auth/me', '/api/v1/clients', '/api/v1/dashboard', '/api/v1/settings', '/api/v1/profiles', '/api/v1/members']) {
      const res = await app.request(path, { headers: { Authorization: `Bearer ${supa}` } }, authEnv);
      expect(res.status, path).toBe(401);
    }
  });

  it('rotas de negócio exigem token (401) e, com token próprio sem service_role configurada, respondem 503', async () => {
    expect((await app.request('/api/v1/clients', undefined, authEnv)).status).toBe(401);

    const own = await signAccessToken({ id: 'u1', office_id: 'o1', email: 'a@b.com', role: 'admin' }, authEnv.AUTH_JWT_SECRET as string);
    const semServiceRole: Env = { ...authEnv, SUPABASE_SERVICE_ROLE_KEY: undefined };
    const res = await app.request('/api/v1/clients', { headers: { Authorization: `Bearer ${own}` } }, semServiceRole);
    expect(res.status).toBe(503);
  });

  it('/api/v1/me continua aceitando apenas o token do Supabase (legado até a feat-5)', async () => {
    const own = await signAccessToken({ id: 'u1', office_id: 'o1', email: 'a@b.com', role: 'admin' }, authEnv.AUTH_JWT_SECRET as string);
    expect((await app.request('/api/v1/me', { headers: { Authorization: `Bearer ${own}` } }, authEnv)).status).toBe(401);
    expect((await app.request('/api/v1/me', { headers: { Authorization: `Bearer ${await token()}` } }, authEnv)).status).toBe(200);
  });

  it('change-password valida a nova senha (422) com token próprio válido', async () => {
    const own = await signAccessToken({ id: 'u1', office_id: 'o1', email: 'a@b.com', role: 'admin' }, authEnv.AUTH_JWT_SECRET as string);
    const res = await post('/api/v1/auth/change-password', { current_password: 'abc', new_password: 'curta' }, authEnv, { Authorization: `Bearer ${own}` });
    expect(res.status).toBe(422);
  });
});
