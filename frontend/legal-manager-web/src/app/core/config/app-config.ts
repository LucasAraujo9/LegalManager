/**
 * Configuração PÚBLICA do frontend (URL e anon/publishable key do Supabase são públicas por design;
 * a segurança vem do RLS e da validação do JWT na API). NUNCA colocar service_role aqui.
 * Para produção, troque apiUrl pela URL do Worker publicado (ou use fileReplacements do Angular).
 */
// export const APP_CONFIG = {
//   supabaseUrl: 'https://qxigsokkmzwcunxiajwk.supabase.co',
//   supabaseAnonKey: 'sb_publishable_yFQUKreeaD2xQdSYeYAMUA_mKsBOV-W',
//   apiUrl: 'http://localhost:8787',
// } as const;

export const APP_CONFIG = {
  supabaseUrl: 'https://qxigsokkmzwcunxiajwk.supabase.co',
  supabaseAnonKey: 'sb_publishable_yFQUKreeaD2xQdSYeYAMUA_mKsBOV-W',
  apiUrl: 'https://legal-manager-api.lucas-arsza.workers.dev'
} as const;