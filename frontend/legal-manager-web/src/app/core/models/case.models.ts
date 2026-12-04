export type CaseStatus = 'active' | 'suspended' | 'closed' | 'archived';

export const CASE_STATUS_LABEL: Record<CaseStatus, string> = {
  active: 'Ativo',
  suspended: 'Suspenso',
  closed: 'Encerrado',
  archived: 'Arquivado',
};

export const CASE_STATUSES = Object.keys(CASE_STATUS_LABEL) as CaseStatus[];

export interface LegalCase {
  id: string;
  client_id: string;
  client_name: string | null;
  cnj_number: string | null;
  title: string;
  court: string | null;
  instance: string | null;
  court_division: string | null;
  district: string | null;
  legal_area: string | null;
  case_class: string | null;
  subject: string | null;
  opposing_party: string | null;
  responsible_id: string | null;
  distribution_date: string | null;
  status: CaseStatus;
  notes: string | null;
  created_at: string;
}

export interface CaseInput {
  client_id: string;
  cnj_number: string | null;
  title: string;
  court: string | null;
  instance: string | null;
  court_division: string | null;
  district: string | null;
  legal_area: string | null;
  case_class: string | null;
  subject: string | null;
  opposing_party: string | null;
  responsible_id: string | null;
  distribution_date: string | null;
  status: CaseStatus;
  notes: string | null;
}

export interface CaseListQuery {
  search: string;
  status: CaseStatus | '';
  client_id?: string;
  page: number;
  pageSize: number;
}

export interface Profile {
  id: string;
  full_name: string;
  role: string;
  oab_number: string | null;
}
