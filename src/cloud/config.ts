// Filled in at build time from .env. When empty, the app runs in demo mode.
declare const __SUPABASE_URL__: string;
declare const __SUPABASE_KEY__: string;
export const SUPABASE_URL = typeof __SUPABASE_URL__ === 'string' ? __SUPABASE_URL__.replace(/\/+$/, '') : '';
export const SUPABASE_KEY = typeof __SUPABASE_KEY__ === 'string' ? __SUPABASE_KEY__ : '';
export const CLOUD = !!(SUPABASE_URL && SUPABASE_KEY);
