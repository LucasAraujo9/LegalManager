/** Data de hoje (YYYY-MM-DD) no fuso de Brasília — "vencido" depende do dia no Brasil, não do UTC do servidor. */
export function todayBr(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(now);
}

/** Soma dias a uma data YYYY-MM-DD (aritmética em UTC, sem efeito de fuso/horário de verão). */
export function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}
