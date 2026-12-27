import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { State } from './types';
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
}
const StoreContext = createContext<Ctx>(null!);
export const useStore = () => useContext(StoreContext);

interface Props {
  children: ReactNode; storageKey?: string;
  initial?: (cached: State | null) => State;
  /** Saves changes to a server. Returns null when a change is local only. */
  sync?: (prev: State, next: State) => Promise<unknown> | null;
}
export function StoreProvider({ children, storageKey = DEMO_KEY, initial = cached => cached ?? seed(), sync }: Props) {
  const [s, setS] = useState<State>(() => initial(load(storageKey)));
  const ref = useRef(s);
  const [toasts, setToasts] = useState<Toast[]>([]);
  useEffect(() => { try { localStorage.setItem(storageKey, JSON.stringify(sync ? { ...s, customers: [] } : s)); } catch { /* keep working in memory */ } }, [s]);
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
  const reset = () => {
    if (sync) return notify('Restoring demo data is only available in demo mode.', 'error');
    apply(seed()); notify('Demonstration data restored.');
  };
  return <StoreContext.Provider value={{ s, toasts, run, notify, reset }}>{children}</StoreContext.Provider>;
}
export const me = (s: State) => s.staff.find(x => x.id === s.currentStaffId) ?? s.staff[0];
export const staffName = (s: State, id: string) => s.staff.find(x => x.id === id)?.name ?? '—';
export const customerName = (s: State, id: string | null) => id ? s.customers.find(x => x.id === id)?.name ?? '—' : 'Walk-in customer';
