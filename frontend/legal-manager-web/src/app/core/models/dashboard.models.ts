import { TaskPriority } from './task.models';

export type StatTone = 'primary' | 'success' | 'warning' | 'danger' | 'neutral';

export interface DashboardStat {
  key: string;
  label: string;
  value: number;
  icon: string;
  tone: StatTone;
  hint?: string;
  /** Rota para onde o cartão leva (opcional). */
  link?: string;
}

export interface ChartSeries {
  labels: string[];
  values: number[];
}

/** Resposta de GET /api/v1/dashboard. */
export interface DashboardResponse {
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
  movements_by_month: ChartSeries;
  cases_by_area: ChartSeries;
  recent_movements: {
    id: string;
    description: string;
    movement_date: string;
    source: 'manual' | 'integration';
    case_id: string;
    case_title: string | null;
    case_cnj_number: string | null;
    client_name: string | null;
  }[];
  deadlines: {
    id: string;
    description: string;
    kind: 'internal' | 'procedural';
    due_date: string;
    case_title: string | null;
    case_cnj_number: string | null;
    overdue: boolean;
  }[];
  open_tasks: {
    id: string;
    title: string;
    priority: TaskPriority;
    status: 'pending' | 'in_progress';
    due_date: string | null;
  }[];
}

const MONTH_ABBR = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

/** "2024-06" → "Jun/24". */
export function monthLabel(ym: string): string {
  const [y, m] = ym.split('-');
  return `${MONTH_ABBR[Number(m) - 1] ?? ym}/${(y ?? '').slice(2)}`;
}

export function toStats(c: DashboardResponse['counts']): DashboardStat[] {
  return [
    { key: 'total', label: 'Total de processos', value: c.cases_total, icon: 'gavel', tone: 'primary', link: '/processos' },
    { key: 'active', label: 'Processos ativos', value: c.cases_active, icon: 'play_circle_outline', tone: 'success', link: '/processos' },
    { key: 'archived', label: 'Processos arquivados', value: c.cases_archived, icon: 'inventory_2', tone: 'neutral', link: '/processos' },
    { key: 'clients', label: 'Clientes ativos', value: c.clients_active, icon: 'groups', tone: 'primary', link: '/clientes' },
    { key: 'tasks', label: 'Tarefas pendentes', value: c.tasks_open, icon: 'task_alt', tone: 'warning', link: '/tarefas' },
    { key: 'soon', label: 'Prazos próximos', value: c.deadlines_upcoming, icon: 'event_upcoming', tone: 'warning', hint: 'nos próximos 7 dias', link: '/prazos' },
    { key: 'overdue', label: 'Prazos vencidos', value: c.deadlines_overdue, icon: 'event_busy', tone: c.deadlines_overdue > 0 ? 'danger' : 'neutral', link: '/prazos' },
    { key: 'movements', label: 'Movimentações (30 dias)', value: c.movements_30d, icon: 'timeline', tone: 'primary' },
  ];
}
