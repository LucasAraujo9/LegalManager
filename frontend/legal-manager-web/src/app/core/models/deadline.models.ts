import { todayIso } from './task.models';

export type DeadlineKind = 'internal' | 'procedural';
export type DeadlineStatus = 'pending' | 'done';
export type DeadlineView = 'upcoming' | 'overdue' | 'pending' | 'done' | '';

export const DEADLINE_KIND_LABEL: Record<DeadlineKind, string> = { internal: 'Interno', procedural: 'Processual' };
export const DEADLINE_KINDS = Object.keys(DEADLINE_KIND_LABEL) as DeadlineKind[];

export interface Deadline {
  id: string;
  kind: DeadlineKind;
  description: string;
  due_date: string;
  case_id: string | null;
  assignee_id: string | null;
  status: DeadlineStatus;
  completed_at: string | null;
  notes: string | null;
  assignee_name: string | null;
  case_title: string | null;
  case_cnj_number: string | null;
}

export interface DeadlineInput {
  kind: DeadlineKind;
  description: string;
  due_date: string;
  case_id: string | null;
  assignee_id: string | null;
  status: DeadlineStatus;
  notes: string | null;
}

export interface DeadlineListQuery {
  view: DeadlineView;
  kind: DeadlineKind | '';
  search: string;
  page: number;
  pageSize: number;
}

/** Dias entre hoje e a data de vencimento (negativo = vencido). Calculado em data local, sem fuso. */
export function daysUntil(dueDate: string): number {
  const [ty, tm, td] = todayIso().split('-').map(Number) as [number, number, number];
  const [y, m, d] = dueDate.split('-').map(Number) as [number, number, number];
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(ty, tm - 1, td)) / 86_400_000);
}

export function dueLabel(dueDate: string): string {
  const n = daysUntil(dueDate);
  if (n === 0) return 'Vence hoje';
  if (n === 1) return 'Vence amanhã';
  if (n > 1) return `Faltam ${n} dias`;
  return n === -1 ? 'Venceu ontem' : `Venceu há ${-n} dias`;
}
