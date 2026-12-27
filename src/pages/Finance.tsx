import { useState } from 'react';
import { LuPlus } from 'react-icons/lu';
import { useStore, staffName, customerName } from '../store';
import { figures, sum, cashBalance, outstanding, balanceByCustomer, buckets, today, monthToDate, inRange } from '../lib/selectors';
import { kes, fmtDate, fmtDateTime, dayKey, addDays, parseDay } from '../lib/format';
import { PageHeader, Card, Stat, Stats, Table, Badge, Tabs, Filter, Search } from '../components/ui';
import { BarChart, Donut, PALETTE } from '../components/charts';
import { ExpenseModal, PaymentModal, EXPENSE_CATEGORIES, METHODS } from '../components/forms';
import type { Customer } from '../types';

const TABS = ['Summary', 'Expenses', 'Payments', 'Outstanding'] as const;
export default function Finance() {
  const { s } = useStore();
  const [tab, setTab] = useState<(typeof TABS)[number]>('Summary');
  const [by, setBy] = useState<'Daily' | 'Monthly'>('Daily');
  const [adding, setAdding] = useState(false);
  const [payer, setPayer] = useState<Customer | null>(null);
  const [cat, setCat] = useState('All categories'), [method, setMethod] = useState('All methods'), [q, setQ] = useState('');
  const day = figures(s, today()), month = figures(s, monthToDate());
  const debts = balanceByCustomer(s);
  const periods = by === 'Daily'
    ? Array.from({ length: 14 }, (_, i) => { const k = dayKey(addDays(-i)); return { label: fmtDate(k), from: k, to: k }; })
    : buckets('monthly').reverse().map(b => ({ ...b, label: parseDay(b.from).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) }));
  const summary = periods.map(p => ({ ...p, f: figures(s, p) }));
  const chart = buckets(by === 'Daily' ? 'daily' : 'monthly').map(b => ({ label: b.label, rev: sum(s.sales.filter(x => inRange(x.date, b)), x => x.total), exp: sum(s.expenses.filter(x => inRange(x.date, b)), x => x.amount) }));
  const expenses = s.expenses.filter(e => (cat === 'All categories' || e.category === cat) && e.description.toLowerCase().includes(q.toLowerCase())).sort((a, b) => b.date.localeCompare(a.date));
  const payments = s.payments.filter(p => (method === 'All methods' || p.method === method) && (customerName(s, p.customerId) + p.ref).toLowerCase().includes(q.toLowerCase()));
  const revenueSplit = [...METHODS.map(m => ({ name: m === 'Bank' ? 'Bank payments' : m === 'Other' ? 'Other methods' : `${m} sales`, value: sum(month.sales, x => sum(s.payments.filter(p => p.saleId === x.id && p.method === m), p => p.amount)) })), { name: 'Credit sales (unpaid)', value: month.creditUnpaid }];
  return <>
    <PageHeader title="Finance & Expenses" sub="Money received, money owed and money spent are kept separate"><button className="btn btn-primary" onClick={() => setAdding(true)}><LuPlus />Record expense</button></PageHeader>
    <Stats>
      <Stat label="Sales this month" value={kes(month.revenue)} hint={`Today ${kes(day.revenue)}. Includes credit.`} />
      <Stat label="Money received this month" value={kes(month.collected)} hint={`Today ${kes(day.collected)}. Includes debt repayments.`} tone="emerald" />
      <Stat label="Expenses this month" value={kes(month.expenses)} hint={`Today ${kes(day.expenses)}`} tone="amber" />
      <Stat label="Owed by customers" value={kes(outstanding(s))} hint="Not yet collected" tone="rose" />
      <Stat label="Est. profit this month" value={kes(month.profit)} hint="Sales − expenses. Not cash in hand." tone={month.profit >= 0 ? 'emerald' : 'rose'} />
      <Stat label="Expected cash balance" value={kes(cashBalance(s))} hint={`Opening ${kes(s.business.openingCash)} + received − spent, all methods`} />
    </Stats>
    <Tabs tabs={TABS} value={tab} onChange={t => { setTab(t); setQ(''); }} />
    {tab === 'Summary' && <div className="grid gap-4 lg:grid-cols-3">
      <Card title="Revenue and expenditure" className="lg:col-span-2" action={<Filter label="Period" value={by} onChange={v => setBy(v as 'Daily')} options={['Daily', 'Monthly']} />}><BarChart data={chart} series={[{ key: 'rev', name: 'Sales', color: PALETTE[0] }, { key: 'exp', name: 'Expenses', color: PALETTE[3] }]} /></Card>
      <Card title="This month's sales by how paid"><Donut data={revenueSplit} /></Card>
      <Card title={`${by} financial summary`} className="lg:col-span-3"><Table key={by} rows={summary} page={7} rowKey={r => r.label} empty="Nothing recorded." cols={[
        { h: by === 'Daily' ? 'Day' : 'Month', c: r => <b>{r.label}</b> }, { h: 'Sales', r: true, c: r => kes(r.f.revenue) }, { h: 'Still on credit', r: true, c: r => kes(r.f.creditUnpaid) },
        { h: 'Received', r: true, c: r => kes(r.f.collected) }, { h: 'Expenses', r: true, c: r => kes(r.f.expenses) }, { h: 'Est. profit', r: true, c: r => <b className={r.f.profit < 0 ? 'text-rose-600' : ''}>{kes(r.f.profit)}</b> }, { h: 'Cash movement', r: true, c: r => kes(r.f.cashFlow) },
      ]} /></Card>
    </div>}
    {tab === 'Expenses' && <div className="grid items-start gap-4 lg:grid-cols-3">
      <Card className="lg:col-span-2"><div className="mb-3 flex flex-wrap gap-2"><Search value={q} onChange={setQ} placeholder="Search description" /><Filter label="Category" value={cat} onChange={setCat} options={['All categories', ...EXPENSE_CATEGORIES]} /></div>
        <Table rows={expenses} rowKey={e => e.id} empty="No expenses match." cols={[{ h: 'Date', c: e => fmtDate(e.date) }, { h: 'Category', c: e => <Badge>{e.category}</Badge> }, { h: 'Description', c: e => e.description }, { h: 'Paid by', c: e => e.method }, { h: 'Amount', r: true, c: e => <b>{kes(e.amount)}</b> }]} /></Card>
      <Card title="This month by category"><Donut data={EXPENSE_CATEGORIES.map(c => ({ name: c, value: sum(month.expensesList.filter(e => e.category === c), e => e.amount) }))} /></Card>
    </div>}
    {tab === 'Payments' && <Card title="Payment history"><div className="mb-3 flex flex-wrap gap-2"><Search value={q} onChange={setQ} placeholder="Search customer or reference" /><Filter label="Method" value={method} onChange={setMethod} options={['All methods', ...METHODS]} /></div>
      <Table rows={payments} rowKey={p => p.id} empty="No payments match." cols={[{ h: 'When', c: p => fmtDateTime(p.date) }, { h: 'Customer', c: p => customerName(s, p.customerId) }, { h: 'Method', c: p => p.method }, { h: 'Reference', c: p => p.ref || '—' }, { h: 'Received by', c: p => staffName(s, p.staffId) }, { h: 'Amount', r: true, c: p => <b>{kes(p.amount)}</b> }]} /></Card>}
    {tab === 'Outstanding' && <Card title="Outstanding customer payments"><Table rows={s.customers.filter(c => debts[c.id] > 0).sort((a, b) => debts[b.id] - debts[a.id])} rowKey={c => c.id} empty="No outstanding balances. Every sale is paid." cols={[
      { h: 'Customer', c: c => <><b>{c.name}</b><div className="text-xs text-slate-500">{c.phone}</div></> }, { h: 'Category', c: c => c.category }, { h: 'Owes', r: true, c: c => <b className="text-rose-600">{kes(debts[c.id])}</b> }, { h: '', r: true, c: c => <button className="btn btn-secondary btn-sm" onClick={() => setPayer(c)}>Record payment</button> },
    ]} /></Card>}
    {adding && <ExpenseModal onClose={() => setAdding(false)} />}
    {payer && <PaymentModal customer={payer} owed={debts[payer.id]} onClose={() => setPayer(null)} />}
  </>;
}
