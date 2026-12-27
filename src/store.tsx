import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { State } from './types';
import { seed } from './data/seed';

const KEY = 'was-prototype-v1';
function load(): State {
  try { const raw = localStorage.getItem(KEY); if (raw) { const s = JSON.parse(raw); if (s.version === 1) return s; } } catch { /* storage unavailable or corrupt */ }
  return seed();
}
export type Toast = { id: number; text: string; kind: 'ok' | 'error' };
interface Ctx {
  s: State; toasts: Toast[];
  /** Run a business action. Shows feedback and returns false if it was refused. */
  run: (fn: (s: State) => State, ok: string) => boolean;
  notify: (text: string, kind?: Toast['kind']) => void;
  reset: () => void;
}
const StoreContext = createContext<Ctx>(null!);
export const useStore = () => useContext(StoreContext);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [s, setS] = useState<State>(load);
  const ref = useRef(s);
  const [toasts, setToasts] = useState<Toast[]>([]);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* keep working in memory */ } }, [s]);
  const notify: Ctx['notify'] = (text, kind = 'ok') => {
    const id = Date.now() + Math.random();
    setToasts(t => [...t.slice(-2), { id, text, kind }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 4500);
  };
  const run: Ctx['run'] = (fn, ok) => {
    try { const next = fn(ref.current); ref.current = next; setS(next); notify(ok); return true; }
    catch (e) { notify((e as Error).message, 'error'); return false; }
  };
  const reset = () => { const next = seed(); ref.current = next; setS(next); notify('Demonstration data restored.'); };
  return <StoreContext.Provider value={{ s, toasts, run, notify, reset }}>{children}</StoreContext.Provider>;
}
export const me = (s: State) => s.staff.find(x => x.id === s.currentStaffId) ?? s.staff[0];
export const staffName = (s: State, id: string) => s.staff.find(x => x.id === id)?.name ?? '—';
export const customerName = (s: State, id: string | null) => id ? s.customers.find(x => x.id === id)?.name ?? '—' : 'Walk-in customer';
