export type TaskStatus = 'pending' | 'in_progress' | 'completed' | 'cancelled';
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';

export const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  pending: 'Pendente',
  in_progress: 'Em andamento',
  completed: 'Concluída',
  cancelled: 'Cancelada',
};

export const TASK_PRIORITY_LABEL: Record<TaskPriority, string> = {
  low: 'Baixa',
  medium: 'Média',
  high: 'Alta',
  urgent: 'Urgente',
};

export const TASK_STATUSES = Object.keys(TASK_STATUS_LABEL) as TaskStatus[];
export const TASK_PRIORITIES = Object.keys(TASK_PRIORITY_LABEL) as TaskPriority[];

export interface Task {
  id: string;
  title: string;
  description: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  assignee_id: string | null;
  client_id: string | null;
  case_id: string | null;
  start_date: string | null;
  due_date: string | null;
  completed_at: string | null;
  assignee_name: string | null;
  client_name: string | null;
  case_title: string | null;
}

export interface TaskInput {
  title: string;
  description: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  assignee_id: string | null;
  client_id: string | null;
  case_id: string | null;
  start_date: string | null;
  due_date: string | null;
}

/** "open" = pendentes + em andamento. */
export type TaskView = 'open' | TaskStatus | '';

export interface TaskListQuery {
  search: string;
  status: TaskView;
  priority: TaskPriority | '';
  page: number;
  pageSize: number;
}

/** Data local de hoje no formato YYYY-MM-DD (para comparar com due_date). */
export function todayIso(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export const isOpen = (t: Pick<Task, 'status'>): boolean => t.status === 'pending' || t.status === 'in_progress';
export const isOverdue = (t: Pick<Task, 'status' | 'due_date'>): boolean => isOpen(t) && !!t.due_date && t.due_date < todayIso();
