import { describe, expect, it } from 'vitest';
import { sign } from 'hono/jwt';
import { createApp } from './app';
import type { Env } from './lib/env';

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
