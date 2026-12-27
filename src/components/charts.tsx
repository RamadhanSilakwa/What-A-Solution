/** Lightweight SVG charts (stand-ins with a data-first API, easy to swap for Recharts). */
import { useState } from 'react';
import { kes } from '../lib/format';

export const PALETTE = ['#0e7490', '#1e3a8a', '#22b8d6', '#f59e0b', '#94a3b8', '#10b981', '#e11d48', '#8b5cf6', '#64748b'];
type Series = { key: string; name: string; color: string };

export function BarChart({ data, series, format = kes }: { data: ({ label: string } & Record<string, number | string>)[]; series: Series[]; format?: (n: number) => string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.flatMap(d => series.map(s => Number(d[s.key]))));
  const mag = 10 ** Math.floor(Math.log10(max)), top = Math.ceil(max / mag * 2) / 2 * mag;
  if (!data.some(d => series.some(s => Number(d[s.key]) > 0))) return <p className="py-16 text-center text-slate-500">No data for this period.</p>;
  const short = (n: number) => n >= 1000 ? `${+(n / 1000).toFixed(1)}k` : String(Math.round(n));
  const every = Math.ceil(data.length / 7);
  return <div>
    <div className="mb-2 flex min-h-10 flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
      {series.map(s => <span key={s.key} className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm" style={{ background: s.color }} />{s.name}{hover !== null && <b className="tabular-nums">{format(Number(data[hover][s.key]))}</b>}</span>)}
      <span className="text-slate-400">{hover !== null ? data[hover].label : 'Hover or tap a bar'}</span>
    </div>
    <div className="flex gap-2">
      <div className="flex h-48 w-9 flex-col justify-between text-right text-[10px] text-slate-400"><span>{short(top)}</span><span>{short(top / 2)}</span><span>0</span></div>
      <div className="min-w-0 flex-1">
        <div className="relative flex h-48 items-end gap-0.5 border-b border-slate-200 sm:gap-1" onMouseLeave={() => setHover(null)}>
          <div className="absolute inset-x-0 top-0 border-t border-dashed border-slate-100" /><div className="absolute inset-x-0 top-1/2 border-t border-dashed border-slate-100" />
          {data.map((d, i) => <button type="button" key={i} aria-label={`${d.label}: ${series.map(s => s.name + ' ' + format(Number(d[s.key]))).join(', ')}`} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onClick={() => setHover(i)}
            className={'relative flex h-full flex-1 items-end justify-center gap-px rounded-t ' + (hover === i ? 'bg-slate-100' : '')}>
            {series.map(s => <span key={s.key} className="w-full max-w-5 rounded-t-sm" style={{ height: `${Number(d[s.key]) / top * 100}%`, background: s.color }} />)}
          </button>)}
        </div>
        <div className="mt-1 flex gap-0.5 sm:gap-1">{data.map((d, i) => <span key={i} className="flex-1 overflow-visible whitespace-nowrap text-center text-[10px] text-slate-400">{(data.length - 1 - i) % every === 0 ? d.label : ''}</span>)}</div>
      </div>
    </div>
  </div>;
}

export function Donut({ data, format = kes, centre = 'Total' }: { data: { name: string; value: number }[]; format?: (n: number) => string; centre?: string }) {
  const rows = data.filter(d => d.value > 0), total = rows.reduce((s, d) => s + d.value, 0);
  if (!total) return <p className="py-10 text-center text-slate-500">No data for this period.</p>;
  let off = 0;
  return <div className="flex flex-wrap items-center justify-center gap-5">
    <div className="relative size-36 shrink-0">
      <svg viewBox="0 0 42 42" className="-rotate-90" role="img" aria-label={rows.map(d => `${d.name} ${format(d.value)}`).join(', ')}>
        {rows.map((d, i) => { const p = d.value / total * 100; const el = <circle key={d.name} cx="21" cy="21" r="15.915" fill="none" stroke={PALETTE[i % PALETTE.length]} strokeWidth="6" strokeDasharray={`${p} ${100 - p}`} strokeDashoffset={-off} />; off += p; return el; })}
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center"><span className="text-[10px] text-slate-500">{centre}</span><b className="text-xs">{format(total)}</b></div>
    </div>
    <ul className="min-w-44 flex-1 space-y-1.5">{rows.map((d, i) => <li key={d.name} className="flex items-center gap-2"><i className="size-2.5 shrink-0 rounded-sm" style={{ background: PALETTE[i % PALETTE.length] }} /><span className="flex-1">{d.name}</span><b className="tabular-nums">{format(d.value)}</b><span className="w-9 text-right text-xs text-slate-400">{Math.round(d.value / total * 100)}%</span></li>)}</ul>
  </div>;
}
