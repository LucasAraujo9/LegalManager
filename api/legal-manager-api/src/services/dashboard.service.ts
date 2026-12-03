import { addDays, todayBr } from '../lib/dates';
import type { DashboardRepo, DeadlineRow, OpenTaskRow, RecentMovementRow } from '../repositories/dashboard.repository';

export interface Series {
  labels: string[];
  values: number[];
}

export interface DashboardData {
  today: string;
  counts: {
    cases_total: number;
    cases_active: number;
    cases_archived: number;
    clients_active: number;
    tasks_open: number;
    deadlines_upcoming: number;
    deadlines_overdue: number;
    movements_30d: number;
  };
  movements_by_month: Series;
  cases_by_area: Series;
  recent_movements: RecentMovementRow[];
  deadlines: (DeadlineRow & { overdue: boolean })[];
  open_tasks: OpenTaskRow[];
}

const UPCOMING_DAYS = 7;
const MONTHS = 6;

/** Últimos `n` meses (YYYY-MM), do mais antigo ao atual, a partir de uma data YYYY-MM-DD. */
export function lastMonths(today: string, n: number): string[] {
  const [y, m] = today.split('-').map(Number) as [number, number];
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - (n - 1 - i), 1));
    return d.toISOString().slice(0, 7);
  });
}

/** Conta ocorrências por mês (no fuso de Brasília) dentro dos meses informados. */
export function countByMonth(isoDates: string[], months: string[]): Series {
  const counts = new Map(months.map((m) => [m, 0]));
  for (const iso of isoDates) {
    const key = todayBr(new Date(iso)).slice(0, 7);
    if (counts.has(key)) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return { labels: months, values: months.map((m) => counts.get(m) ?? 0) };
}

/** Agrupa por valor (vazio vira "Não informada"), maiores primeiro; acima de `top` agrupa em "Outras". */
export function groupAreas(areas: (string | null)[], top = 6): Series {
  const counts = new Map<string, number>();
  for (const a of areas) {
    const key = a?.trim() || 'Não informada';
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR'));
  const head = sorted.slice(0, top);
  const rest = sorted.slice(top).reduce((sum, [, n]) => sum + n, 0);
  if (rest > 0) head.push(['Outras', rest]);
  return { labels: head.map(([k]) => k), values: head.map(([, n]) => n) };
}

/** Indicadores do dashboard, calculados a partir do banco do próprio escritório (sem dados externos). */
export class DashboardService {
  constructor(
    private readonly repo: DashboardRepo,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async get(): Promise<DashboardData> {
    const now = this.now();
    const today = todayBr(now);
    const months = lastMonths(today, MONTHS);
    const monthsStart = `${months[0]}-01T00:00:00-03:00`;
    const since30 = new Date(now.getTime() - 30 * 86_400_000).toISOString();

    const [
      casesTotal, casesActive, casesArchived, clientsActive, tasksOpen, upcoming, overdue, movements30,
      movementDates, areas, recent, deadlines, openTasks,
    ] = await Promise.all([
      this.repo.countCases(),
      this.repo.countCases('active'),
      this.repo.countCases('archived'),
      this.repo.countActiveClients(),
      this.repo.countOpenTasks(),
      this.repo.countPendingDeadlines({ from: today, to: addDays(today, UPCOMING_DAYS) }),
      this.repo.countPendingDeadlines({ before: today }),
      this.repo.countMovementsSince(since30),
      this.repo.movementDatesSince(monthsStart),
      this.repo.caseAreas(),
      this.repo.recentMovements(5),
      this.repo.attentionDeadlines(addDays(today, UPCOMING_DAYS), 8),
      this.repo.openTasks(5),
    ]);

    return {
      today,
      counts: {
        cases_total: casesTotal,
        cases_active: casesActive,
        cases_archived: casesArchived,
        clients_active: clientsActive,
        tasks_open: tasksOpen,
        deadlines_upcoming: upcoming,
        deadlines_overdue: overdue,
        movements_30d: movements30,
      },
      movements_by_month: countByMonth(movementDates, months),
      cases_by_area: groupAreas(areas),
      recent_movements: recent,
      deadlines: deadlines.map((d) => ({ ...d, overdue: d.due_date < today })),
      open_tasks: openTasks,
    };
  }
}
