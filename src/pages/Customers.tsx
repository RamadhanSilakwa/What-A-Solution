import { useState } from 'react';
import { LuUserPlus, LuPhone, LuMapPin } from 'react-icons/lu';
import { useStore } from '../store';
import { balanceByCustomer, sum, paidMap, saleStatus } from '../lib/selectors';
import { kes, fmtDate, fmtDateTime } from '../lib/format';
import { PageHeader, Card, Stat, Stats, Table, Badge, Modal, Search, Filter } from '../components/ui';
import { CustomerModal, PaymentModal, CATEGORIES } from '../components/forms';

export default function Customers() {
  const { s } = useStore();
  const [q, setQ] = useState(''), [cat, setCat] = useState('All categories'), [owing, setOwing] = useState('All balances'), [sort, setSort] = useState('name');
  const [viewId, setView] = useState<string | null>(null);
  const [form, setForm] = useState<'new' | 'edit' | null>(null);
  const [pay, setPay] = useState(false);
  const debts = balanceByCustomer(s), paid = paidMap(s);
  const rows = s.customers.map(c => { const sales = s.sales.filter(x => x.customerId === c.id); return { c, sales, total: sum(sales, x => x.total), owed: debts[c.id] ?? 0 }; });
  const shown = rows.filter(r => `${r.c.name} ${r.c.phone.replace(/\s/g, '')} ${r.c.phone} ${r.c.location}`.toLowerCase().includes(q.toLowerCase()) && (cat === 'All categories' || r.c.category === cat) && (owing === 'All balances' || (owing === 'Owing') === r.owed > 0))
    .sort((a, b) => sort === 'owed' ? b.owed - a.owed : sort === 'total' ? b.total - a.total : a.c.name.localeCompare(b.c.name));
  const view = rows.find(r => r.c.id === viewId);
  const deliveries = s.deliveries.filter(d => d.customerId === viewId);
  return <>
    <PageHeader title="Customers" sub="Profiles, purchase history and balances"><button className="btn btn-primary" onClick={() => setForm('new')}><LuUserPlus />Register customer</button></PageHeader>
    <Stats>
      <Stat label="Registered customers" value={String(rows.length)} /><Stat label="Customers owing" value={String(rows.filter(r => r.owed > 0).length)} tone="rose" />
      <Stat label="Total outstanding" value={kes(sum(rows, r => r.owed))} tone="rose" /><Stat label="Purchases by registered" value={kes(sum(rows, r => r.total))} hint="All recorded history" />
    </Stats>
    <Card>
      <div className="mb-3 flex flex-wrap gap-2"><Search value={q} onChange={setQ} placeholder="Search name, phone or location" /><Filter label="Category" value={cat} onChange={setCat} options={['All categories', ...CATEGORIES]} /><Filter label="Balance" value={owing} onChange={setOwing} options={['All balances', 'Owing', 'Settled']} /><Filter label="Sort" value={sort} onChange={setSort} options={[['name', 'Sort: name'], ['owed', 'Sort: amount owed'], ['total', 'Sort: total purchases']]} /></div>
      <Table rows={shown} rowKey={r => r.c.id} empty="No customers match. Try another search or register a new customer." onRow={r => setView(r.c.id)} cols={[
        { h: 'Customer', c: r => <><button className="cursor-pointer text-left font-semibold text-brand-900">{r.c.name}</button><div className="text-xs text-slate-500">{r.c.phone}</div></> },
        { h: 'Category', c: r => <Badge tone="blue">{r.c.category}</Badge> }, { h: 'Location', c: r => r.c.location },
        { h: 'Total purchases', r: true, c: r => kes(r.total) }, { h: 'Balance', r: true, c: r => r.owed ? <b className="text-rose-600">{kes(r.owed)}</b> : <span className="text-slate-400">Settled</span> },
      ]} />
    </Card>
    {view && !form && !pay && <Modal wide title={view.c.name} onClose={() => setView(null)}>
      <div className="mb-3 flex flex-wrap items-center gap-3 text-slate-600"><Badge tone="blue">{view.c.category}</Badge><span className="flex items-center gap-1"><LuPhone />{view.c.phone}</span><span className="flex items-center gap-1"><LuMapPin />{view.c.location}</span><span>Since {fmtDate(view.c.createdAt)}</span></div>
      <div className="mb-3 grid grid-cols-3 gap-2"><Stat label="Total purchases" value={kes(view.total)} /><Stat label="Visits" value={String(view.sales.length)} /><Stat label="Owes" value={kes(view.owed)} tone="rose" /></div>
      <div className="mb-3 grid gap-2 rounded-lg bg-slate-50 p-3 sm:grid-cols-2"><div><b className="text-xs">Delivery information</b><div>{view.c.delivery || '—'}</div><div className="text-xs text-slate-500">{deliveries.length} deliveries on record</div></div><div><b className="text-xs">Notes</b><div>{view.c.notes || '—'}</div></div></div>
      <div className="mb-3 flex gap-2"><button className="btn btn-primary" disabled={!view.owed} onClick={() => setPay(true)}>Record payment</button><button className="btn btn-secondary" onClick={() => setForm('edit')}>Edit profile</button></div>
      <div className="px-4 sm:px-5"><h3 className="mb-2 font-semibold">Purchase history</h3><Table rows={view.sales} page={6} rowKey={x => x.id} empty="No purchases yet." cols={[
        { h: 'Receipt', c: x => x.no }, { h: 'When', c: x => fmtDateTime(x.date) }, { h: 'Items', c: x => x.lines.map(l => `${l.qty}× ${l.name}`).join(', ') }, { h: 'Status', c: x => <Badge>{saleStatus(x, paid[x.id] ?? 0)}</Badge> }, { h: 'Total', r: true, c: x => kes(x.total) },
      ]} /></div>
    </Modal>}
    {form && <CustomerModal customer={form === 'edit' ? view?.c : undefined} onClose={() => setForm(null)} />}
    {pay && view && <PaymentModal customer={view.c} owed={view.owed} onClose={() => setPay(false)} />}
  </>;
}
