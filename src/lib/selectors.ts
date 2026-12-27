import type { State, Sale, Line } from '../types';
import { dayKey, addDays, parseDay } from './format';

export type Range = { from: string; to: string };
export const inRange = (date: string, r: Range) => { const k = dayKey(date); return k >= r.from && k <= r.to; };
export const today = (): Range => ({ from: dayKey(), to: dayKey() });
export const lastDays = (n: number): Range => ({ from: dayKey(addDays(1 - n)), to: dayKey() });
export const monthToDate = (): Range => ({ from: dayKey().slice(0, 8) + '01', to: dayKey() });

export const sum = <T,>(a: T[], f: (x: T) => number) => a.reduce((s, x) => s + f(x), 0);
export const paidMap = (s: State) => { const m: Record<string, number> = {}; for (const p of s.payments) m[p.saleId] = (m[p.saleId] ?? 0) + p.amount; return m; };
export const balanceBySale = (s: State) => { const paid = paidMap(s); return Object.fromEntries(s.sales.map(x => [x.id, Math.max(0, x.total - (paid[x.id] ?? 0))])); };
export const balanceByCustomer = (s: State) => {
  const bal = balanceBySale(s); const out: Record<string, number> = {};
  for (const x of s.sales) if (x.customerId && bal[x.id] > 0) out[x.customerId] = (out[x.customerId] ?? 0) + bal[x.id];
  return out;
};
export const outstanding = (s: State) => sum(Object.values(balanceBySale(s)), x => x);
export const litresOf = (lines: Line[]) => sum(lines, l => l.qty * l.litres);
export const saleStatus = (sale: Sale, paid: number) => paid >= sale.total ? 'Paid' : paid > 0 ? 'Part paid' : 'Credit';

export function figures(s: State, r: Range) {
  const sales = s.sales.filter(x => inRange(x.date, r));
  const payments = s.payments.filter(x => inRange(x.date, r));
  const expenses = s.expenses.filter(x => inRange(x.date, r));
  const revenue = sum(sales, x => x.total);
  const spent = sum(expenses, x => x.amount);
  const collected = sum(payments, x => x.amount);
  const bal = balanceBySale(s);
  return {
    sales, payments, expensesList: expenses, revenue, expenses: spent, profit: revenue - spent, collected,
    creditUnpaid: sum(sales, x => bal[x.id]), cashFlow: collected - spent,
    litres: sum(sales, x => litresOf(x.lines)), count: sales.length,
  };
}
/** Money the business should be holding: opening balance + everything received - everything spent. */
export const cashBalance = (s: State) => s.business.openingCash + sum(s.payments, p => p.amount) - sum(s.expenses, e => e.amount);

export const usesProduction = (s: State) => s.business.model !== 'supplier';
export const usesSupplier = (s: State) => s.business.model !== 'own';
export const visibleStock = (s: State) => s.stock.filter(i => i.id !== 'raw' || usesProduction(s));
export const lowStock = (s: State) => visibleStock(s).filter(i => i.qty <= i.min);

export function byProduct(sales: Sale[]) {
  const m: Record<string, { name: string; units: number; litres: number; value: number }> = {};
  for (const x of sales) for (const l of x.lines) {
    const e = (m[l.productId] ??= { name: l.name, units: 0, litres: 0, value: 0 });
    e.units += l.qty; e.litres += l.qty * l.litres; e.value += l.qty * l.price;
  }
  return Object.values(m).sort((a, b) => b.value - a.value);
}

/** Time buckets for trend charts, oldest first. */
export function buckets(period: 'daily' | 'weekly' | 'monthly', now = new Date()) {
  const out: (Range & { label: string })[] = [];
  const short = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  if (period === 'daily') for (let i = 13; i >= 0; i--) { const d = addDays(-i, now); out.push({ label: short(d), from: dayKey(d), to: dayKey(d) }); }
  else if (period === 'weekly') for (let i = 7; i >= 0; i--) { const end = addDays(-7 * i, now), start = addDays(-6, end); out.push({ label: short(start), from: dayKey(start), to: dayKey(end) }); }
  else for (let i = 5; i >= 0; i--) {
    const start = new Date(now.getFullYear(), now.getMonth() - i, 1), end = new Date(now.getFullYear(), now.getMonth() - i + 1, 0);
    out.push({ label: start.toLocaleDateString('en-GB', { month: 'short' }), from: dayKey(start), to: dayKey(end) });
  }
  return out;
}
export function bucketsFor(r: Range) {
  const days = Math.round((parseDay(r.to).getTime() - parseDay(r.from).getTime()) / 864e5) + 1;
  const step = days <= 16 ? 1 : days <= 112 ? 7 : 30;
  const out: (Range & { label: string })[] = [];
  for (let d = parseDay(r.from); dayKey(d) <= r.to; d = addDays(step, d)) {
    const end = dayKey(addDays(step - 1, d));
    out.push({ label: d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), from: dayKey(d), to: end > r.to ? r.to : end });
  }
  return out;
}
