import { useState } from 'react';
import { LuPlus, LuPhone, LuMapPin } from 'react-icons/lu';
import { useStore, staffName } from '../store';
import * as A from '../lib/actions';
import { sum, balanceBySale } from '../lib/selectors';
import { kes, fmtDate, dayKey } from '../lib/format';
import { PageHeader, Card, Stat, Stats, Badge, Modal, Form, Search, Filter, Tabs, type FieldDef } from '../components/ui';
import { phoneCheck, METHODS } from '../components/forms';
import type { Delivery, Method, DeliveryStatus } from '../types';

export default function Deliveries() {
  const { s, run, commit } = useStore();
  const [tab, setTab] = useState<'Open' | 'Completed' | 'Cancelled' | 'All'>('Open');
  const [q, setQ] = useState(''), [status, setStatus] = useState('Any status');
  const [creating, setCreating] = useState(false);
  const [closing, setClosing] = useState<Delivery | null>(null);
  const [cust, setCust] = useState('');
  const bal = balanceBySale(s);
  const open = (d: Delivery) => !['Delivered', 'Cancelled'].includes(d.status);
  const total = (d: Delivery) => sum(d.lines, l => l.qty * l.price) + d.fee;
  const payLabel = (d: Delivery) => { if (d.status === 'Cancelled') return 'Cancelled'; if (!d.saleId) return 'Due on delivery'; const sale = s.sales.find(x => x.id === d.saleId)!; return !bal[sale.id] ? 'Paid' : bal[sale.id] < sale.total ? 'Part paid' : 'Credit'; };
  const list = s.deliveries.filter(d => (tab === 'All' || (tab === 'Open' ? open(d) : tab === 'Completed' ? d.status === 'Delivered' : d.status === 'Cancelled')) && (status === 'Any status' || d.status === status) && `${d.name} ${d.phone} ${d.location}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => tab === 'Open' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date));
  const staff = s.staff.filter(x => x.active);
  const set = (d: Delivery, st: DeliveryStatus, who?: string) => run(x => A.updateDelivery(x, d.id, st, who), st === 'Assigned' && who ? `Assigned to ${staffName(s, who)}.` : `Status: ${st}.`);
  const chosen = s.customers.find(c => c.id === cust);
  const fields: FieldDef[] = [
    { name: 'name', label: 'Customer name', required: true }, { name: 'phone', label: 'Phone number', type: 'tel', required: true, check: phoneCheck }, { name: 'location', label: 'Delivery location', required: true },
    { name: 'product', label: 'Product', type: 'select', options: s.products.filter(p => p.active).map(p => [p.id, `${p.name} · ${kes(p.price)}`]) }, { name: 'qty', label: 'Quantity', type: 'number', required: true, min: 1, step: '1' },
    { name: 'product2', label: 'Second product (optional)', type: 'select', options: [['', 'None'], ...s.products.filter(p => p.active).map(p => [p.id, p.name] as [string, string])] }, { name: 'qty2', label: 'Second quantity', type: 'number', min: 1, step: '1' },
    { name: 'fee', label: 'Delivery fee (KES)', type: 'number', min: 0, required: true }, { name: 'date', label: 'Scheduled date', type: 'date', required: true },
    { name: 'staff', label: 'Assign to', type: 'select', options: [['', 'Assign later'], ...staff.map(x => [x.id, x.name] as [string, string])] }, { name: 'notes', label: 'Instructions', type: 'textarea' },
  ];
  return <>
    <PageHeader title="Deliveries" sub="Schedule, assign and track orders"><button className="btn btn-primary" onClick={() => { setCust(''); setCreating(true); }}><LuPlus />New delivery</button></PageHeader>
    <Stats>
      <Stat label="Pending (unassigned)" value={String(s.deliveries.filter(d => d.status === 'Pending').length)} tone="amber" /><Stat label="In progress" value={String(s.deliveries.filter(d => d.status === 'Assigned' || d.status === 'Out for delivery').length)} />
      <Stat label="Completed" value={String(s.deliveries.filter(d => d.status === 'Delivered').length)} tone="emerald" /><Stat label="Value of open orders" value={kes(sum(s.deliveries.filter(open), total))} hint="Not revenue until delivered" />
    </Stats>
    <Tabs tabs={['Open', 'Completed', 'Cancelled', 'All'] as const} value={tab} onChange={t => { setTab(t); setStatus('Any status'); }} />
    <div className="mb-3 flex flex-wrap gap-2"><Search value={q} onChange={setQ} placeholder="Search customer, phone or area" /><Filter label="Status" value={status} onChange={setStatus} options={['Any status', 'Pending', 'Assigned', 'Out for delivery', 'Delivered', 'Cancelled']} /></div>
    {!list.length && <Card><p className="py-8 text-center text-slate-500">No deliveries here. Create one with “New delivery”.</p></Card>}
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{list.map(d => <Card key={d.id}>
      <div data-testid="delivery">
        <div className="flex items-start justify-between gap-2"><b className="text-brand-950">{d.name}</b><Badge>{d.status}</Badge></div>
        <div className="mt-1 space-y-0.5 text-slate-600"><div className="flex items-center gap-1.5"><LuPhone />{d.phone}</div><div className="flex items-center gap-1.5"><LuMapPin />{d.location}</div></div>
        <div className="my-2 rounded-lg bg-slate-50 p-2">{d.lines.map((l, i) => <div key={i}>{l.qty} × {l.name}</div>)}<div className="mt-1 flex justify-between border-t border-slate-200 pt-1"><span className="text-slate-500">Incl. fee {kes(d.fee)}</span><b>{kes(total(d))}</b></div></div>
        <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-slate-500"><span className={open(d) && d.date < dayKey() ? 'font-semibold text-rose-600' : ''}>{fmtDate(d.date)}{open(d) && d.date < dayKey() ? ' (overdue)' : ''}</span><Badge tone={payLabel(d) === 'Paid' ? 'green' : payLabel(d) === 'Cancelled' ? 'gray' : 'amber'}>{payLabel(d)}</Badge></div>
        {d.notes && <div className="mt-1 text-xs text-slate-500">{d.notes}</div>}
        {open(d) ? <div className="mt-3 space-y-2">
          <select aria-label={`Delivery person for ${d.name}`} className="input" value={d.staffId} onChange={e => set(d, e.target.value ? (d.status === 'Out for delivery' ? 'Out for delivery' : 'Assigned') : 'Pending', e.target.value)}><option value="">Unassigned</option>{staff.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
          <div className="flex gap-2">
            {d.status !== 'Out for delivery' ? <button className="btn btn-primary flex-1" disabled={!d.staffId} onClick={() => set(d, 'Out for delivery')}>Dispatch</button> : <button className="btn btn-primary flex-1" onClick={() => setClosing(d)}>Mark delivered</button>}
            <button className="btn btn-danger" onClick={() => set(d, 'Cancelled')}>Cancel</button>
          </div></div> : <div className="mt-2 text-xs text-slate-500">Handled by {d.staffId ? staffName(s, d.staffId) : '—'}</div>}
      </div></Card>)}</div>

    {creating && <Modal wide title="New delivery" onClose={() => setCreating(false)}>
      <label className="mb-3 block"><span className="mb-1 block text-xs font-semibold text-slate-600">Existing customer (fills in details)</span><select className="input" value={cust} onChange={e => setCust(e.target.value)}><option value="">New or walk-in contact</option>{s.customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <Form key={cust} submit="Create delivery" fields={fields} initial={{ name: chosen?.name ?? '', phone: chosen?.phone ?? '', location: chosen?.location ?? '', notes: chosen?.delivery ?? '', date: dayKey(), fee: '100' }} onSubmit={v => {
        const line = (id: string, qty: string) => { const p = s.products.find(x => x.id === id)!; return { productId: id, name: p.name, price: p.price, litres: p.litres, qty: Number(qty) }; };
        const lines = [line(v.product, v.qty), ...(v.product2 ? [line(v.product2, v.qty2)] : [])];
        if (run(st => A.createDelivery(st, { customerId: cust || null, name: v.name, phone: v.phone, location: v.location, lines, fee: Number(v.fee), staffId: v.staff, date: v.date, notes: v.notes }), 'Delivery created.')) { setCreating(false); setTab('Open'); }
      }} />
      {!cust && <p className="mt-2 text-xs text-slate-500">Contacts not on file must pay in full on delivery.</p>}
    </Modal>}
    {closing && <Modal title={`Deliver to ${closing.name}`} onClose={() => setClosing(null)}>
      <p className="mb-3 text-slate-600">Total due <b>{kes(total(closing))}</b>. Confirming records the sale and takes the items out of stock.</p>
      <Form submit="Confirm delivered" initial={{ paid: String(total(closing)), method: 'M-Pesa' }} fields={[{ name: 'paid', label: 'Amount collected (KES)', type: 'number', min: 0, required: true, hint: closing.customerId ? 'Enter less to leave a balance on credit.' : undefined }, { name: 'method', label: 'Method', type: 'select', options: METHODS.filter(m => s.business.methods[m]) }, { name: 'ref', label: 'Reference (optional)' }]}
        onSubmit={v => { commit(st => A.completeDelivery(st, closing.id, Number(v.paid), v.method as Method, v.ref), 'Delivery completed and sale recorded.').then(x => x && setClosing(null)); }} />
    </Modal>}
  </>;
}
