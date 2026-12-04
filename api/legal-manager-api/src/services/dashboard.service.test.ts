import { describe, expect, it, vi } from 'vitest';
import type { DashboardRepo } from '../repositories/dashboard.repository';
import { countByMonth, DashboardService, groupAreas, lastMonths } from './dashboard.service';

describe('lastMonths', () => {
  it('lista 6 meses terminando no atual, atravessando o ano', () => {
    expect(lastMonths('2024-02-15', 6)).toEqual(['2023-09', '2023-10', '2023-11', '2023-12', '2024-01', '2024-02']);
    expect(lastMonths('2024-12-31', 2)).toEqual(['2024-11', '2024-12']);
  });
});

describe('countByMonth', () => {
  it('agrupa no fuso de Brasília e ignora meses fora da janela', () => {
    const months = ['2024-05', '2024-06'];
    const s = countByMonth(
      ['2024-05-10T12:00:00-03:00', '2024-06-01T01:00:00Z' /* ainda é 31/05 em Brasília */, '2024-06-20T12:00:00-03:00', '2023-01-01T12:00:00-03:00'],
      months,
    );
    expect(s).toEqual({ labels: months, values: [2, 1] });
  });
});

describe('groupAreas', () => {
  it('ordena, trata vazio e agrupa excedente em "Outras"', () => {
    const s = groupAreas(['Cível', 'Cível', 'Família', null, '  ', 'Penal', 'Fiscal'], 2);
    expect(s.labels).toEqual(['Cível', 'Não informada', 'Outras']);
    expect(s.values).toEqual([2, 2, 3]);
  });

  it('sem dados devolve séries vazias', () => {
    expect(groupAreas([])).toEqual({ labels: [], values: [] });
  });
});

describe('DashboardService', () => {
  const repo = (): DashboardRepo => ({
    countCases: vi.fn().mockImplementation(async (s?: string) => (s === 'active' ? 4 : s === 'archived' ? 1 : 6)),
    countActiveClients: vi.fn().mockResolvedValue(3),
    countOpenTasks: vi.fn().mockResolvedValue(5),
    countPendingDeadlines: vi.fn().mockImplementation(async (r: { before?: string }) => (r.before ? 2 : 7)),
    countMovementsSince: vi.fn().mockResolvedValue(9),
    movementDatesSince: vi.fn().mockResolvedValue(['2024-06-03T12:00:00-03:00']),
    caseAreas: vi.fn().mockResolvedValue(['Cível']),
    recentMovements: vi.fn().mockResolvedValue([]),
    attentionDeadlines: vi.fn().mockResolvedValue([
      { id: 'a', description: 'x', kind: 'procedural', due_date: '2024-06-04', case_title: null, case_cnj_number: null },
      { id: 'b', description: 'y', kind: 'internal', due_date: '2024-06-05', case_title: null, case_cnj_number: null },
    ]),
    openTasks: vi.fn().mockResolvedValue([]),
  });

  it('monta indicadores, usa "hoje" de Brasília e marca vencidos', async () => {
    const r = repo();
    // 02:30 UTC de 05/06 ainda é 04/06 em Brasília
    const data = await new DashboardService(r, () => new Date('2024-06-05T02:30:00Z')).get();
    expect(data.today).toBe('2024-06-04');
    expect(data.counts).toMatchObject({ cases_total: 6, cases_active: 4, cases_archived: 1, clients_active: 3, tasks_open: 5, deadlines_upcoming: 7, deadlines_overdue: 2, movements_30d: 9 });
    expect(r.countPendingDeadlines).toHaveBeenCalledWith({ from: '2024-06-04', to: '2024-06-11' });
    expect(r.countPendingDeadlines).toHaveBeenCalledWith({ before: '2024-06-04' });
    expect(data.deadlines.map((d) => d.overdue)).toEqual([false, false]);
    expect(data.movements_by_month.labels).toHaveLength(6);
    expect(data.movements_by_month.values.at(-1)).toBe(1);
  });
});
