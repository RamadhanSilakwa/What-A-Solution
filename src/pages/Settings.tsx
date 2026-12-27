import { useState } from 'react';
import { useStore } from '../store';
import * as A from '../lib/actions';
import { PageHeader, Card, Form, Modal } from '../components/ui';
import { METHODS, phoneCheck } from '../components/forms';
import { ModelPicker } from './Production';
import type { Product } from '../types';

export default function Settings() {
  const { s, run, commit, reset } = useStore();
  const [confirm, setConfirm] = useState(false);
  const b = s.business;
  const Toggle = ({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) => <label className="flex cursor-pointer items-center justify-between gap-3 border-b border-slate-100 py-2.5"><span>{label}</span><input type="checkbox" className="size-4 accent-cyan-700" checked={on} onChange={e => set(e.target.checked)} /></label>;
  return <>
    <PageHeader title="Settings" sub="Saved in this browser only" />
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Card title="Business profile">
        <Form submit="Save profile" initial={{ name: b.name, phone: b.phone, email: b.email, location: b.location, openingCash: String(b.openingCash) }} fields={[
          { name: 'name', label: 'Business name', required: true }, { name: 'phone', label: 'Contact phone', type: 'tel', required: true, check: phoneCheck },
          { name: 'email', label: 'Email', type: 'email', check: v => /^\S+@\S+\.\S+$/.test(v) ? null : 'Enter a valid email.' }, { name: 'location', label: 'Business location', required: true },
          { name: 'openingCash', label: 'Opening cash balance (KES)', type: 'number', min: 0, required: true },
        ]} onSubmit={v => { run(st => ({ ...st, business: { ...st.business, ...v, openingCash: Number(v.openingCash) } }), 'Business profile saved.'); }} />
      </Card>
      <div className="space-y-4">
        <Card title="Operating model"><ModelPicker /></Card>
        <Card title="Payment methods">{METHODS.map(m => <Toggle key={m} label={m} on={b.methods[m]} set={v => run(st => {
          const methods = { ...st.business.methods, [m]: v }; if (!Object.values(methods).some(Boolean)) throw new Error('Keep at least one payment method on.');
          return { ...st, business: { ...st.business, methods } };
        }, `${m} ${v ? 'enabled' : 'disabled'}.`)} />)}</Card>
        <Card title="Preferences">
          <Toggle label="Show low stock alerts on Overview" on={s.prefs.showAlerts} set={v => run(st => ({ ...st, prefs: { ...st.prefs, showAlerts: v } }), 'Preference saved.')} />
          <Toggle label="Compact tables" on={s.prefs.compact} set={v => run(st => ({ ...st, prefs: { ...st.prefs, compact: v } }), 'Preference saved.')} />
          <label className="flex items-center justify-between gap-3 py-2.5"><span>Default chart period</span><select className="input !w-auto" value={s.prefs.chartPeriod} onChange={e => run(st => ({ ...st, prefs: { ...st.prefs, chartPeriod: e.target.value as 'daily' } }), 'Preference saved.')}><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option></select></label>
        </Card>
      </div>
      <Card title="Products and pricing">
        <Form key={s.products.length} submit="Save products" initial={Object.fromEntries(s.products.map(p => [p.id, String(p.price)]))} fields={s.products.map(p => ({ name: p.id, label: `${p.name} (KES)`, type: 'number' as const, min: 1, required: true }))}
          onSubmit={v => { run(st => ({ ...st, products: st.products.map(p => ({ ...p, price: Number(v[p.id]) })) }), 'Prices saved.'); }} />
        <div className="mt-3 border-t border-slate-100 pt-3">{s.products.map(p => <Toggle key={p.id} label={`Sell ${p.name}`} on={p.active} set={on => run(st => ({ ...st, products: st.products.map(x => x.id === p.id ? { ...x, active: on } : x) }), 'Product updated.')} />)}</div>
        <h3 className="mb-2 mt-4 font-semibold">Add a water product</h3>
        <Form submit="Add product" fields={[{ name: 'name', label: 'Name', required: true }, { name: 'kind', label: 'Type', type: 'select', options: [['refill', 'Refill'], ['bulk', 'Bulk order']] }, { name: 'litres', label: 'Litres per unit', type: 'number', min: 0.1, required: true }, { name: 'price', label: 'Price (KES)', type: 'number', min: 1, required: true }]}
          onSubmit={v => run(st => { if (st.products.some(p => p.name.toLowerCase() === v.name.toLowerCase())) throw new Error('A product with this name exists.'); return { ...st, products: [...st.products, { id: A.uid(), name: v.name, kind: v.kind as Product['kind'], litres: Number(v.litres), price: Number(v.price), active: true }] }; }, 'Product added.')} />
      </Card>
      <Card title="Minimum stock levels">
        <Form submit="Save minimums" initial={Object.fromEntries(s.stock.map(i => [i.id, String(i.min)]))} fields={s.stock.map(i => ({ name: i.id, label: `${i.name} (${i.unit})`, type: 'number' as const, min: 0, required: true }))}
          onSubmit={v => { commit(st => A.setMinimums(st, Object.fromEntries(st.stock.map(i => [i.id, Number(v[i.id])]))), 'Minimum levels saved.'); }} />
      </Card>
      <Card title="Demonstration data"><p className="mb-3 text-slate-600">Everything here is fictional. Restoring removes all changes you have made in this browser.</p><button className="btn btn-danger" onClick={() => setConfirm(true)}>Restore demo data</button></Card>
    </div>
    {confirm && <Modal title="Restore demo data?" onClose={() => setConfirm(false)}><p className="mb-4">Your recorded sales, customers and other changes will be discarded.</p><div className="flex justify-end gap-2"><button className="btn btn-secondary" onClick={() => setConfirm(false)}>Keep my changes</button><button className="btn btn-danger" onClick={() => { reset(); setConfirm(false); }}>Restore</button></div></Modal>}
  </>;
}
