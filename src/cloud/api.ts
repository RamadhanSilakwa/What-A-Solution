/** Small client for Supabase Auth and its data API (swap for @supabase/supabase-js if preferred). */
import { SUPABASE_URL as URL_, SUPABASE_KEY as KEY } from './config';

interface Session { access_token: string; refresh_token: string; expires_at: number; user: { id: string; email?: string } }
const SESSION = 'was-supabase-session';
let session: Session | null = null;
try { session = JSON.parse(localStorage.getItem(SESSION) ?? 'null'); } catch { /* signed out */ }

const keep = (s: Session | null) => { session = s; try { s ? localStorage.setItem(SESSION, JSON.stringify(s)) : localStorage.removeItem(SESSION); } catch { /* memory only */ } };
export const currentUser = () => session?.user ?? null;

async function call(path: string, init: RequestInit = {}, token?: string) {
  let res: Response;
  try {
    res = await fetch(URL_ + path, { ...init, headers: { apikey: KEY, 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init.headers } });
  } catch { throw new Error('Cannot reach Supabase. Check your connection and project URL.'); }
  const text = await res.text();
  let body: any = null;
  try { body = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  if (!res.ok) {
    const err = new Error(body?.error_description ?? body?.msg ?? body?.message ?? `Request failed (${res.status}).`);
    throw Object.assign(err, { status: res.status, code: body?.code });
  }
  return body;
}
async function grant(type: 'password' | 'refresh_token', payload: object) {
  const b = await call(`/auth/v1/token?grant_type=${type}`, { method: 'POST', body: JSON.stringify(payload) });
  keep({ access_token: b.access_token, refresh_token: b.refresh_token, expires_at: Date.now() + b.expires_in * 1000, user: b.user });
}
export const signIn = (email: string, password: string) => grant('password', { email, password });

let refreshing: Promise<void> | null = null;
async function token() {
  if (!session) throw new Error('Please sign in again.');
  if (Date.now() > session.expires_at - 60_000) {
    // one refresh at a time: refresh tokens are single use
    refreshing ??= grant('refresh_token', { refresh_token: session.refresh_token })
      .catch(e => { if (e.status === 400 || e.status === 401) keep(null); throw e; })
      .finally(() => { refreshing = null; });
    await refreshing;
  }
  return session!.access_token;
}
export async function signOut() {
  const t = session?.access_token;
  keep(null);
  if (t) await call('/auth/v1/logout?scope=local', { method: 'POST' }, t).catch(() => {});
}
/** Reads every matching row; the API returns at most 1,000 per request. Give an `order` for stable pages. */
export async function select<T>(table: string, query = 'select=*') {
  const all: T[] = [];
  for (;;) {
    const page = await call(`/rest/v1/${table}?${query}&limit=1000&offset=${all.length}`, {}, await token()) as T[];
    all.push(...page);
    if (page.length < 1000) return all;
  }
}
export const upsert = async (table: string, rows: object[], conflict: string) =>
  call(`/rest/v1/${table}?on_conflict=${conflict}`, { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(rows) }, await token());
export const rpc = async (fn: string, args: object) => call(`/rest/v1/rpc/${fn}`, { method: 'POST', body: JSON.stringify(args) }, await token());
