import { useState } from 'react';
import { useStore, staffName } from '../store';
import * as A from '../lib/actions';
import { buckets, inRange, sum, usesProduction, usesSupplier, lastDays } from '../lib/selectors';
import { num, dayKey, fmtDate, fmtDateTime } from '../lib/format';
import { PageHeader, Card, Stat, Stats, Table, Form } from '../components/ui';
import { BarChart, PALETTE } from '../components/charts';
import type { Model } from '../types';

export const MODELS: [Model, string, string][] = [['own', 'Own production', 'You purify your own water'], ['supplier', 'Supplier sourced', 'You buy treated water'], ['hybrid', 'Hybrid', 'Both']];
const ACTIVITIES = ['Sediment filtration', 'Carbon filtration', 'Reverse osmosis', 'UV treatment', 'Filter backwash', 'Tank cleaning'];

export function ModelPicker() {
  const { s, run } = useStore();
  return <div className="grid gap-2 sm:grid-cols-3">{MODELS.map(([id, name, hint]) => <button key={id} aria-pressed={s.business.model === id} onClick={() => run(st => ({ ...st, business: { ...st.business, model: id } }), `Operating model: ${name}.`)}
    className={'cursor-pointer rounded-lg border p-3 text-left ' + (s.business.model === id ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-500' : 'border-slate-200 bg-white')}><b>{name}</b><div className="text-xs text-slate-500">{hint}</div></button>)}</div>;
}

export default function Production() {
  const { s, commit } = useStore();
  const [acts, setActs] = useState<string[]>(ACTIVITIES.slice(0, 4));
  const runs = [...s.production].sort((a, b) => b.date.localeCompare(a.date));
  const recent = runs.filter(p => inRange(p.date, lastDays(30)));
  const raw = sum(recent, p => p.raw), out = sum(recent, p => p.output);
  const intake = s.movements.filter(m => m.itemId === 'water' && m.type === 'Received');
  const chart = buckets('daily').map(b => ({ label: b.label, out: sum(runs.filter(p => inRange(p.date, b)), p => p.output), loss: sum(runs.filter(p => inRange(p.date, b)), p => p.raw - p.output) }));
  return <>
    <PageHeader title="Water Production" sub="The screen adapts to how your business gets its water" />
    <div className="mb-4"><ModelPicker /></div>
    {usesProduction(s) && <>
      <Stats>
        <Stat label="Raw water processed (30 days)" value={num(raw) + ' L'} /><Stat label="Purified produced (30 days)" value={num(out) + ' L'} tone="emerald" />
        <Stat label="Losses / wastage" value={num(raw - out) + ' L'} tone="amber" hint={raw ? `${num((raw - out) / raw * 100)}% of raw water` : ''} /><Stat label="Raw water on hand" value={num(s.stock.find(i => i.id === 'raw')!.qty) + ' L'} />
      </Stats>
      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <Card title="Record production">
          <Form submit="Save production run" initial={{ date: dayKey() }} fields={[
            { name: 'date', label: 'Production date', type: 'date', required: true }, { name: 'raw', label: 'Raw water processed (L)', type: 'number', required: true, min: 1 },
            { name: 'output', label: 'Purified water produced (L)', type: 'number', required: true, min: 0 }, { name: 'notes', label: 'Notes' },
          ]} onSubmit={v => commit(st => A.recordProduction(st, { date: v.date, raw: Number(v.raw), output: Number(v.output), notes: v.notes, activities: acts }), 'Production recorded. Stock updated.').then(Boolean)}>
            {v => <><div className="mb-2 rounded-lg bg-slate-50 p-2">Loss / wastage: <b>{v.raw && v.output ? num(Number(v.raw) - Number(v.output)) + ' L' : '—'}</b></div>
              <fieldset><legend className="mb-1 text-xs font-semibold text-slate-600">Filtration and purification done</legend><div className="grid grid-cols-2 gap-1">{ACTIVITIES.map(a => <label key={a} className="flex items-center gap-2"><input type="checkbox" checked={acts.includes(a)} onChange={() => setActs(x => x.includes(a) ? x.filter(y => y !== a) : [...x, a])} />{a}</label>)}</div></fieldset></>}
          </Form>
        </Card>
        <Card title="Output and losses (14 days)"><BarChart data={chart} format={n => num(n) + ' L'} series={[{ key: 'out', name: 'Purified', color: PALETTE[0] }, { key: 'loss', name: 'Loss', color: PALETTE[3] }]} /></Card>
      </div>
      <Card title="Production history" className="mb-4"><Table rows={runs} rowKey={p => p.id} empty="No production runs yet." cols={[
        { h: 'Date', c: p => <b>{fmtDate(p.date)}</b> }, { h: 'Raw', r: true, c: p => num(p.raw) + ' L' }, { h: 'Purified', r: true, c: p => num(p.output) + ' L' }, { h: 'Loss', r: true, c: p => num(p.raw - p.output) + ' L' },
        { h: 'Activities', c: p => <span className="block max-w-72 whitespace-normal text-xs">{p.activities.join(', ') || '—'}{p.notes && ` · ${p.notes}`}</span> }, { h: 'By', c: p => staffName(s, p.staffId) },
      ]} /></Card>
    </>}
    {usesSupplier(s) && <Card title="Treated water from suppliers">
      <p className="mb-3 text-slate-600">Record deliveries under Inventory → Receive stock. Total received: <b>{num(sum(intake, m => m.qty))} L</b>.</p>
      <Table rows={intake} rowKey={m => m.id} empty="No supplier water received yet." cols={[{ h: 'When', c: m => fmtDateTime(m.date) }, { h: 'Supplier', c: m => m.note.replace('From ', '').replace('Treated water from ', '') }, { h: 'Litres', r: true, c: m => num(m.qty) + ' L' }, { h: 'Received by', c: m => staffName(s, m.staffId) }]} />
    </Card>}
  </>;
}
