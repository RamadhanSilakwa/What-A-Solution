import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { State, Op } from './types';
import { seed } from './data/seed';

const DEMO_KEY = 'was-prototype-v1';
function load(key: string): State | null {
  try { const raw = localStorage.getItem(key); if (raw) { const s = JSON.parse(raw); if (s.version === 1) return s; } } catch { /* storage unavailable or corrupt */ }
  return null;
}
export type Toast = { id: number; text: string; kind: 'ok' | 'error' };
interface Ctx {
  s: State; toasts: Toast[];
  /** Run a business action. Shows feedback and returns false if it was refused. */
  run: (fn: (s: State) => State, ok: string) => boolean;
  notify: (text: string, kind?: Toast['kind']) => void;
  reset: () => void;
  /** For money and stock. In Supabase mode the server applies the change first; nothing changes on screen if it refuses.
      Resolves to the new state, or null if refused. */
  commit: (fn: (s: State) => State, ok: string) => Promise<State | null>;
}
export interface Server {
  send: (ops: Op[]) => Promise<void>;
  /** Fresh copy of everything the server holds. */
  fetch: () => Promise<Partial<State>>;
}
const StoreContext = createContext<Ctx>(null!);
export const useStore = () => useContext(StoreContext);

interface Props {
  children: ReactNode; storageKey?: string;
  initial?: (cached: State | null) => State;
  /** Saves changes to a server. Returns null when a change is local only. */
  sync?: (prev: State, next: State) => Promise<unknown> | null;
  server?: Server;
}
export function StoreProvider({ children, storageKey = DEMO_KEY, initial = cached => cached ?? seed(), sync, server }: Props) {
  const [s, setS] = useState<State>(() => initial(load(storageKey)));
  const ref = useRef(s);
  const [toasts, setToasts] = useState<Toast[]>([]);
  useEffect(() => { try { localStorage.setItem(storageKey, JSON.stringify(server ? { ...s, customers: [], sales: [], payments: [], movements: [], production: [] } : s)); } catch { /* keep working in memory */ } }, [s]);
  const notify: Ctx['notify'] = (text, kind = 'ok') => {
    const id = Date.now() + Math.random();
    setToasts(t => [...t.slice(-2), { id, text, kind }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 4500);
  };
  const apply = (next: State) => { ref.current = next; setS(next); };
  /** Undo only the rows the server refused, keeping any later work. */
  const undo = (prev: State, failed: State) => {
    const back = <T extends { id: string }>(now: T[], before: T[], after: T[]) => now.flatMap(x => {
      if (after.find(y => y.id === x.id) !== x) return [x];
      const old = before.find(y => y.id === x.id); return old ? [old] : [];
    });
    apply({ ...ref.current, products: back(ref.current.products, prev.products, failed.products), customers: back(ref.current.customers, prev.customers, failed.customers) });
  };
  const run: Ctx['run'] = (fn, ok) => {
    try {
      const prev = ref.current, next = fn(prev); apply(next);
      const saving = sync?.(prev, next);
      if (saving) saving.then(() => notify(ok), e => { undo(prev, next); notify(`Not saved: ${(e as Error).message}`, 'error'); });
      else notify(ok);
      return true;
    }
    catch (e) { notify((e as Error).message, 'error'); return false; }
  };
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const commit: Ctx['commit'] = async (fn, ok) => {
    if (busy.current) return null;
    let next: State, ops: Op[];
    try { ({ pending: ops = [], ...next } = fn(ref.current)); }
    catch (e) { notify((e as Error).message, 'error'); return null; }
    if (!server) { apply(next); notify(ok); return next; }
    busy.current = true; setSaving(true);
    try {
      await server.send(ops);
      // saved: show the server's numbers (receipt numbers, stock after other tills)
      try { next = { ...next, ...await server.fetch() }; notify(ok); }
      catch { notify('Saved, but the screen could not refresh. Reload the page.', 'error'); }
      apply(next); return next;
    } catch (e) {
      notify(`Not saved: ${(e as Error).message}`, 'error');
      await server.fetch().then(d => apply({ ...ref.current, ...d })).catch(() => {});
      return null;
    } finally { busy.current = false; setSaving(false); }
  };
  // pick up other people's changes when returning to the tab
  useEffect(() => {
    if (!server) return;
    const f = () => { if (!busy.current) server.fetch().then(d => { if (!busy.current) apply({ ...ref.current, ...d }); }).catch(() => {}); };
    addEventListener('focus', f); return () => removeEventListener('focus', f);
  }, [server]);
  const reset = () => {
    if (sync) return notify('Restoring demo data is only available in demo mode.', 'error');
    apply(seed()); notify('Demonstration data restored.');
  };
  return <StoreContext.Provider value={{ s, toasts, run, commit, notify, reset }}>{children}
    {saving && <div role="status" className="fixed inset-0 z-[60] grid place-content-center bg-slate-900/30"><span className="rounded-lg bg-white px-5 py-3 font-semibold shadow-lg">Saving…</span></div>}
  </StoreContext.Provider>;
}
export const me = (s: State) => s.staff.find(x => x.id === s.currentStaffId) ?? s.staff[0];
export const staffName = (s: State, id: string) => s.staff.find(x => x.id === id)?.name ?? '—';
export const customerName = (s: State, id: string | null) => id ? s.customers.find(x => x.id === id)?.name ?? '—' : 'Walk-in customer';
