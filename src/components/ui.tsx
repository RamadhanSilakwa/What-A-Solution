import { useEffect, useState, type ReactNode } from 'react';
import { LuX, LuInbox, LuSearch } from 'react-icons/lu';

export function PageHeader({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
    <div><h1 className="text-xl font-bold tracking-tight text-brand-950 sm:text-2xl">{title}</h1>{sub && <p className="mt-0.5 text-slate-500">{sub}</p>}</div>
    <div className="flex flex-wrap gap-2">{children}</div>
  </div>;
}
export function Card({ title, action, children, className = '' }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={'card ' + className}>
    {(title || action) && <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold text-brand-950">{title}</h2>{action}</div>}
    {children}
  </section>;
}
export function Stat({ label, value, hint, icon, tone = 'brand' }: { label: string; value: string; hint?: string; icon?: ReactNode; tone?: 'brand' | 'amber' | 'rose' | 'emerald' }) {
  const t = { brand: 'bg-brand-50 text-brand-600', amber: 'bg-amber-50 text-amber-700', rose: 'bg-rose-50 text-rose-700', emerald: 'bg-emerald-50 text-emerald-700' }[tone];
  return <div className="card !p-4">
    <div className="flex items-start justify-between gap-2"><span className="text-xs font-medium text-slate-500 sm:text-sm">{label}</span>{icon && <span className={'rounded-lg p-1.5 text-base ' + t}>{icon}</span>}</div>
    <div className="mt-1 text-lg font-bold tabular-nums text-brand-950 sm:text-2xl">{value}</div>
    {hint && <div className="mt-0.5 text-xs text-slate-500">{hint}</div>}
  </div>;
}
export const Stats = ({ children }: { children: ReactNode }) => <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">{children}</div>;

const tones: Record<string, string> = {
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-200', amber: 'bg-amber-50 text-amber-800 ring-amber-200', red: 'bg-rose-50 text-rose-700 ring-rose-200',
  blue: 'bg-brand-50 text-brand-600 ring-brand-100', gray: 'bg-slate-100 text-slate-600 ring-slate-200',
};
const statusTone: Record<string, keyof typeof tones> = { Paid: 'green', 'Part paid': 'amber', Credit: 'red', Delivered: 'green', Pending: 'amber', Assigned: 'blue', 'Out for delivery': 'blue', Cancelled: 'gray', Operational: 'green', 'Needs attention': 'amber', 'Out of service': 'red', Pass: 'green', Fail: 'red', 'Awaiting result': 'amber', Active: 'green', Inactive: 'gray', 'Low stock': 'red', OK: 'green' };
export const Badge = ({ children, tone }: { children: string; tone?: keyof typeof tones }) =>
  <span className={'inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ' + tones[tone ?? statusTone[children] ?? 'gray']}>{children}</span>;

export interface Col<T> { h: string; c: (row: T) => ReactNode; r?: boolean }
export function Table<T>({ cols, rows, rowKey, empty, onRow, page = 10 }: { cols: Col<T>[]; rows: T[]; rowKey: (r: T) => string; empty: string; onRow?: (r: T) => void; page?: number }) {
  const [limit, setLimit] = useState(page);
  if (!rows.length) return <div className="flex flex-col items-center gap-2 py-10 text-center text-slate-500"><LuInbox className="text-3xl text-slate-300" />{empty}</div>;
  return <>
    <div className="-mx-4 overflow-x-auto sm:-mx-5"><table className="w-full min-w-max">
      <thead className="border-y border-slate-100 bg-slate-50"><tr>{cols.map(c => <th key={c.h} className={'th ' + (c.r ? '!text-right' : '')}>{c.h}</th>)}</tr></thead>
      <tbody className="divide-y divide-slate-100">{rows.slice(0, limit).map(row =>
        <tr key={rowKey(row)} onClick={onRow && (() => onRow(row))} className={onRow ? 'cursor-pointer hover:bg-brand-50' : ''}>
          {cols.map(c => <td key={c.h} className={'td ' + (c.r ? 'text-right tabular-nums' : '')}>{c.c(row)}</td>)}
        </tr>)}</tbody>
    </table></div>
    {rows.length > limit && <button className="btn btn-secondary btn-sm mt-3" onClick={() => setLimit(limit + 25)}>Show more ({rows.length - limit} left)</button>}
  </>;
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => { const f = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, [onClose]);
  return <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4" onMouseDown={e => e.target === e.currentTarget && onClose()}>
    <div role="dialog" aria-label={title} aria-modal="true" className={'max-h-[92dvh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl ' + (wide ? 'sm:max-w-3xl' : 'sm:max-w-lg')}>
      <div className="mb-4 flex items-center justify-between gap-3"><h2 className="text-lg font-bold text-brand-950">{title}</h2><button className="btn btn-secondary btn-sm" aria-label="Close" onClick={onClose}><LuX /></button></div>
      {children}
    </div>
  </div>;
}
export const Field = ({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) =>
  <label className="block"><span className="mb-1 block text-xs font-semibold text-slate-600">{label}</span>{children}{hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}</label>;

export type FieldDef = { name: string; label: string; type?: 'text' | 'number' | 'date' | 'select' | 'textarea' | 'tel' | 'email' | 'password'; options?: (string | [string, string])[]; required?: boolean; hint?: string; min?: number; step?: string; check?: (v: string) => string | null };
/** Small validated form. onSubmit returns true when the action succeeded. */
export function Form({ fields, initial = {}, submit, onSubmit, children }: { fields: FieldDef[]; initial?: Record<string, string>; submit: string; onSubmit: (v: Record<string, string>) => boolean | void | Promise<boolean>; children?: (v: Record<string, string>) => ReactNode }) {
  const blank = () => Object.fromEntries(fields.map(f => [f.name, initial[f.name] ?? (f.type === 'select' ? [f.options?.[0]].flat()[0] ?? '' : '')]));
  const [v, setV] = useState<Record<string, string>>(blank);
  const [err, setErr] = useState<Record<string, string>>({});
  return <form noValidate className="grid gap-3 sm:grid-cols-2" onSubmit={async e => {
    e.preventDefault();
    const bad: Record<string, string> = {};
    for (const f of fields) {
      const x = f.type === 'password' ? v[f.name] ?? '' : (v[f.name] ?? '').trim();
      if (f.required && !x) bad[f.name] = 'This field is required.';
      else if (x && f.type === 'number' && (!Number.isFinite(Number(x)) || (f.min !== undefined && Number(x) < f.min))) bad[f.name] = `Enter a number of at least ${f.min ?? 0}.`;
      else if (x && f.check?.(x)) bad[f.name] = f.check(x)!;
    }
    setErr(bad);
    if (!Object.keys(bad).length && await onSubmit(Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fields.find(f => f.name === k)?.type === 'password' ? x : x.trim()]))) === true) setV(blank());
  }}>
    {fields.map(f => {
      const p = { className: 'input' + (err[f.name] ? ' !border-rose-400' : ''), name: f.name, value: v[f.name] ?? '', onChange: (e: { target: { value: string } }) => setV({ ...v, [f.name]: e.target.value }) };
      return <div key={f.name} className={f.type === 'textarea' ? 'sm:col-span-2' : ''}><Field label={f.label + (f.required ? ' *' : '')} hint={f.hint}>
        {f.type === 'select' ? <select {...p}>{f.options!.map(o => { const [val, lab] = Array.isArray(o) ? o : [o, o]; return <option key={val} value={val}>{lab}</option>; })}</select>
          : f.type === 'textarea' ? <textarea rows={2} {...p} />
            : <input {...p} type={f.type ?? 'text'} min={f.min} step={f.step ?? (f.type === 'number' ? 'any' : undefined)} />}
      </Field>{err[f.name] && <p role="alert" className="mt-1 text-xs text-rose-600">{err[f.name]}</p>}</div>;
    })}
    {children && <div className="sm:col-span-2">{children(v)}</div>}
    <div className="sm:col-span-2 flex justify-end"><button className="btn btn-primary" type="submit">{submit}</button></div>
  </form>;
}
export const Search = ({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) =>
  <div className="relative min-w-48 flex-1 sm:max-w-xs"><LuSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="input !pl-9" type="search" aria-label={placeholder} placeholder={placeholder} value={value} onChange={e => onChange(e.target.value)} /></div>;
export const Filter = ({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: (string | [string, string])[] }) =>
  <select aria-label={label} className="input !w-auto" value={value} onChange={e => onChange(e.target.value)}>{options.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return <option key={v} value={v}>{l}</option>; })}</select>;
export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: readonly T[]; value: T; onChange: (t: T) => void }) {
  return <div role="tablist" className="mb-4 flex gap-1 overflow-x-auto rounded-lg bg-slate-200/60 p-1 sm:w-fit">{tabs.map(t =>
    <button key={t} role="tab" aria-selected={t === value} className={'cursor-pointer whitespace-nowrap capitalize rounded-md px-3 py-1.5 text-sm font-medium ' + (t === value ? 'bg-white text-brand-900 shadow-sm' : 'text-slate-600')} onClick={() => onChange(t)}>{t}</button>)}</div>;
}
