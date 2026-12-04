export type PersonType = 'fisica' | 'juridica';
export type ClientStatus = 'active' | 'inactive';

export interface ClientAddress {
  street?: string;
  number?: string;
  complement?: string;
  district?: string;
  city?: string;
  state?: string;
  zip?: string;
}

export interface Client {
  id: string;
  person_type: PersonType;
  name: string;
  document: string | null;
  email: string | null;
  phone: string | null;
  address: ClientAddress | null;
  notes: string | null;
  status: ClientStatus;
  created_at: string;
  updated_at: string;
}

export interface ClientInput {
  person_type: PersonType;
  name: string;
  document: string | null;
  email: string | null;
  phone: string | null;
  address: ClientAddress | null;
  notes: string | null;
  status?: ClientStatus;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ClientListQuery {
  search: string;
  status: ClientStatus | '';
  page: number;
  pageSize: number;
}
