export interface Movement {
  id: string;
  case_id: string;
  movement_date: string;
  description: string;
  source: 'manual' | 'integration';
  provider: string | null;
  created_at: string;
}

export interface MovementInput {
  movement_date: string; // YYYY-MM-DD
  description: string;
}
