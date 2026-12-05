import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { CasesRepository } from '../repositories/cases.repository';
import { ClientsRepository } from '../repositories/clients.repository';
import { DashboardRepository } from '../repositories/dashboard.repository';
import { DeadlinesRepository } from '../repositories/deadlines.repository';
import { DocumentsRepository } from '../repositories/documents.repository';
import { MembersRepository } from '../repositories/members.repository';
import { MovementsRepository } from '../repositories/movements.repository';
import { SettingsRepository } from '../repositories/settings.repository';
import { TasksRepository } from '../repositories/tasks.repository';
import { OfficeScope } from './office-scope';

interface Call {
  table: string;
  chain: { method: string; args: unknown[] }[];
}

/**
 * Cliente falso que registra TODA cadeia de chamadas (from → select/eq/...). É um Proxy "encadeável":
 * qualquer método devolve o próprio builder e `await` resolve com resultado vazio.
 */
function recordingClient() {
  const calls: Call[] = [];
  const builder = (call: Call): unknown =>
    new Proxy(() => undefined, {
      get(_t, prop) {
        if (prop === 'then') return (resolve: (v: unknown) => void) => resolve({ data: [], error: null, count: 0 });
        return (...args: unknown[]) => {
          call.chain.push({ method: String(prop), args });
          return builder(call);
        };
      },
    });
  const client = {
    from(table: string) {
      const call: Call = { table, chain: [] };
      calls.push(call);
      return builder(call);
    },
  } as unknown as SupabaseClient;
  return { client, calls };
}

const OFFICE = 'office-A';
const USER = 'user-1';
const hasOfficeFilter = (c: Call) => c.chain.some((x) => x.method === 'eq' && x.args[0] === 'office_id' && x.args[1] === OFFICE);
const insertPayload = (c: Call) => c.chain.find((x) => x.method === 'insert')?.args[0] as Record<string, unknown> | undefined;

describe('OfficeScope', () => {
  it('select, update e delete sempre filtram por office_id do usuário', async () => {
    const { client, calls } = recordingClient();
    const scope = new OfficeScope(client, OFFICE, USER);
    await scope.from('clients').select('*');
    await scope.from('clients').update({ name: 'x' });
    await scope.from('clients').delete();
    expect(calls).toHaveLength(3);
    calls.forEach((c) => expect(hasOfficeFilter(c)).toBe(true));
  });

  it('insert grava office_id e created_by do token e SOBRESCREVE valores vindos do chamador', async () => {
    const { client, calls } = recordingClient();
    const scope = new OfficeScope(client, OFFICE, USER);
    await scope.from('clients').insert({ name: 'x', office_id: 'office-B', created_by: 'invasor' });
    expect(insertPayload(calls[0]!)).toMatchObject({ name: 'x', office_id: OFFICE, created_by: USER });
  });

  it('insert em users grava office_id mas não envia created_by (a tabela não tem essa coluna)', async () => {
    const { client, calls } = recordingClient();
    await new OfficeScope(client, OFFICE, USER).from('users').insert({ email: 'a@b.com', office_id: 'office-B' });
    const payload = insertPayload(calls[0]!)!;
    expect(payload['office_id']).toBe(OFFICE);
    expect('created_by' in payload).toBe(false);
  });

  it('revokeUserSessions só mexe em refresh_tokens depois de confirmar o usuário no escritório', async () => {
    const { client, calls } = recordingClient();
    await new OfficeScope(client, OFFICE, USER).revokeUserSessions('u1', 'agora');
    expect(calls.map((c) => c.table)).toEqual(['users', 'refresh_tokens']);
    expect(hasOfficeFilter(calls[0]!)).toBe(true);
  });

  it('update não consegue mover o registro para outro escritório', async () => {
    const { client, calls } = recordingClient();
    await new OfficeScope(client, OFFICE, USER).from('clients').update({ office_id: 'office-B', name: 'x' });
    const upd = calls[0]!.chain.find((x) => x.method === 'update')!.args[0] as Record<string, unknown>;
    expect(upd['office_id']).toBe(OFFICE);
  });
});

/**
 * Teste de contrato: executa TODOS os métodos públicos de cada repositório contra o cliente
 * gravador e exige que nenhuma consulta fique sem o filtro de escritório (ou sem office_id no insert).
 * Se alguém adicionar um método novo que esqueça o escopo, este teste quebra.
 */
describe('isolamento entre escritórios: nenhum repositório consulta sem escopo', () => {
  const repos: [string, (s: OfficeScope) => object][] = [
    ['clients', (s) => new ClientsRepository(s)],
    ['cases', (s) => new CasesRepository(s)],
    ['movements', (s) => new MovementsRepository(s)],
    ['tasks', (s) => new TasksRepository(s)],
    ['deadlines', (s) => new DeadlinesRepository(s)],
    ['documents', (s) => new DocumentsRepository(s)],
    ['dashboard', (s) => new DashboardRepository(s)],
    ['settings', (s) => new SettingsRepository(s)],
    ['members', (s) => new MembersRepository(s)],
  ];

  it.each(repos)('%s', async (_name, make) => {
    const { client, calls } = recordingClient();
    const repo = make(new OfficeScope(client, OFFICE, USER)) as Record<string, unknown>;
    const proto = Object.getPrototypeOf(repo) as Record<string, unknown>;
    const methods = Object.getOwnPropertyNames(proto).filter((m) => m !== 'constructor' && typeof proto[m] === 'function');
    expect(methods.length).toBeGreaterThan(0);

    for (const m of methods) {
      // Argumentos genéricos; interessa apenas quais consultas são montadas. Erros de domínio são ignorados.
      const fn = repo[m] as (...a: unknown[]) => Promise<unknown>;
      const input = { page: 1, pageSize: 10, status: 'open', view: 'upcoming', days: 7, title: 't', name: 'n', file_name: 'f' };
      await fn.call(repo, 'id-1', input, input).catch(() => undefined);
      await fn.call(repo, input, 'id-1').catch(() => undefined);
    }

    expect(calls.length).toBeGreaterThan(0);
    calls.forEach((c, i) => {
      const insert = insertPayload(c);
      // refresh_tokens não tem office_id: só vale se o usuário foi conferido ANTES, com o filtro de escritório
      const sessionsOk = () =>
        c.chain.some((x) => x.method === 'eq' && x.args[0] === 'user_id') &&
        calls.slice(0, i).some((p) => p.table === 'users' && hasOfficeFilter(p));
      const ok = c.table === 'offices' ? c.chain.some((x) => x.method === 'eq' && x.args[0] === 'id' && x.args[1] === OFFICE)
        : c.table === 'refresh_tokens' ? sessionsOk()
        : insert ? insert['office_id'] === OFFICE : hasOfficeFilter(c);
      expect(ok, `${_name}: consulta em "${c.table}" sem escopo de escritório`).toBe(true);
    });
  });
});
