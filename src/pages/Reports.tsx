import { useState } from 'react';
import { LuDownload, LuCopy } from 'react-icons/lu';
import { useStore, me, staffName, customerName } from '../store';
import { figures, inRange, sum, byProduct, litresOf, bucketsFor, lastDays, monthToDate, today, balanceBySale, balanceByCustomer, visibleStock, type Range } from '../lib/selectors';
import { kes, num, fmtDate, dayKey } from '../lib/format';
import { toCsv, download } from '../lib/csv';
import { PageHeader, Card, Stat, Stats, Table, Modal, Field, Tabs } from '../components/ui';
import { BarChart, Donut, PALETTE } from '../components/charts';
import { EXPENSE_CATEGORIES } from '../components/forms';
import type { State } from '../types';

type Report = { head: string[]; rows: (string | number)[][]; stats: [string, string][]; bar?: { data: ({ label: string } & Record<string, number | string>)[]; series: { key: string; name: string; color: string }[]; format?: (n: number) => string }; donut?: { data: { name: string; value: number }[]; title: string; format?: (n: number) => string }; note?: string };
const ALL = ['Sales', 'Expenses', 'Profit', 'Inventory', 'Production', 'Customers', 'Staff', 'Deliveries'] as const;
type Kind = (typeof ALL)[number];

export function build(s: State, kind: Kind, r: Range): Report {
  const f = figures(s, r), slots = bucketsFor(r), bal = balanceBySale(s);
  const series = (key: string, name: string, c = 0) => ({ key, name, color: PALETTE[c] });
  const trend = (get: (b: Range) => number) => slots.map(b => ({ label: b.label, v: get(b) }));
  const salesIn = (b: Range) => sum(f.sales.filter(x => inRange(x.date, b)), x => x.total);
  const spentIn = (b: Range) => sum(f.expensesList.filter(x => inRange(x.date, b)), x => x.amount);
  if (kind === 'Sales') { const p = byProduct(f.sales); return { head: ['Receipt', 'Date', 'Customer', 'Items', 'Total (KES)', 'Unpaid (KES)'], rows: f.sales.map(x => [x.no, dayKey(x.date), customerName(s, x.customerId), x.lines.map(l => `${l.qty}x ${l.name}`).join('; '), x.total, bal[x.id]]), stats: [['Sales', kes(f.revenue)], ['Transactions', String(f.count)], ['Litres sold', num(f.litres) + ' L'], ['Still on credit', kes(f.creditUnpaid)]], bar: { data: trend(salesIn), series: [series('v', 'Sales')] }, donut: { title: 'Sales by product (before discounts)', data: p.map(x => ({ name: x.name, value: x.value })) } }; }
  if (kind === 'Expenses') return { head: ['Date', 'Category', 'Description', 'Method', 'Amount (KES)'], rows: [...f.expensesList].sort((a, b) => b.date.localeCompare(a.date)).map(e => [e.date, e.category, e.description, e.method, e.amount]), stats: [['Total expenses', kes(f.expenses)], ['Entries', String(f.expensesList.length)]], bar: { data: trend(spentIn), series: [series('v', 'Expenses', 3)] }, donut: { title: 'By category', data: EXPENSE_CATEGORIES.map(c => ({ name: c, value: sum(f.expensesList.filter(e => e.category === c), e => e.amount) })) } };
  if (kind === 'Profit') return { head: ['Period start', 'Period end', 'Sales (KES)', 'Expenses (KES)', 'Est. profit (KES)', 'Money received (KES)'], rows: slots.map(b => { const x = figures(s, b); return [b.from, b.to, x.revenue, x.expenses, x.profit, x.collected]; }), stats: [['Sales', kes(f.revenue)], ['Expenses', kes(f.expenses)], ['Est. profit', kes(f.profit)], ['Cash movement', kes(f.cashFlow)]], bar: { data: slots.map(b => ({ label: b.label, a: salesIn(b), b: spentIn(b) })), series: [series('a', 'Sales'), series('b', 'Expenses', 3)] }, note: 'Estimate only: sales (including unpaid credit) minus recorded expenses. It excludes tax, depreciation and stock changes, and is not your cash balance.' };
  if (kind === 'Inventory') { const mv = s.movements.filter(m => inRange(m.date, r)); const items = visibleStock(s); const of = (id: string, t: string[]) => sum(mv.filter(m => m.itemId === id && t.includes(m.type)), m => m.qty); return { head: ['Item', 'Unit', 'Current stock', 'Minimum', 'Received', 'Sold', 'Damaged/lost', 'Est. value (KES)'], rows: items.map(i => [i.name, i.unit, i.qty, i.min, of(i.id, ['Received']), 0 - of(i.id, ['Sale']), 0 - of(i.id, ['Damaged / lost']), Math.round(i.qty * i.unitCost)]), stats: [['Est. stock value', kes(sum(items, i => i.qty * i.unitCost))], ['Low stock items', String(items.filter(i => i.qty <= i.min).length)], ['Movements in period', String(mv.length)]], donut: { title: 'Current value by group', data: ['Water', 'Containers', 'Bottled', 'Packaging'].map(g => ({ name: g, value: sum(items.filter(i => i.group === g), i => i.qty * i.unitCost) })) }, note: 'Current stock and value are as of now. Movement columns follow the date range; demo history only holds movements from sample events and your own actions.' }; }
  if (kind === 'Production') { const p = s.production.filter(x => inRange(x.date, r)).sort((a, b) => b.date.localeCompare(a.date)); const raw = sum(p, x => x.raw), out = sum(p, x => x.output); return { head: ['Date', 'Raw (L)', 'Purified (L)', 'Loss (L)', 'Activities'], rows: p.map(x => [x.date, x.raw, x.output, x.raw - x.output, x.activities.join('; ')]), stats: [['Raw processed', num(raw) + ' L'], ['Purified', num(out) + ' L'], ['Loss', num(raw - out) + ' L']], bar: { data: trend(b => sum(p.filter(x => inRange(x.date, b)), x => x.output)), series: [series('v', 'Purified litres')], format: n => num(n) + ' L' } }; }
  if (kind === 'Customers') { const owed = balanceByCustomer(s); const rows = s.customers.map(c => { const x = f.sales.filter(y => y.customerId === c.id); return { c, n: x.length, total: sum(x, y => y.total), litres: sum(x, y => litresOf(y.lines)) }; }).filter(x => x.n).sort((a, b) => b.total - a.total); return { head: ['Customer', 'Category', 'Purchases', 'Litres', 'Total (KES)', 'Owes now (KES)'], rows: rows.map(x => [x.c.name, x.c.category, x.n, Math.round(x.litres * 10) / 10, x.total, owed[x.c.id] ?? 0]), stats: [['Active customers', String(rows.length)], ['Their purchases', kes(sum(rows, x => x.total))], ['Walk-in sales', kes(sum(f.sales.filter(x => !x.customerId), x => x.total))]], donut: { title: 'Purchases by category', data: ['Household', 'Office', 'Wholesale', 'Regular delivery', 'Walk-in'].map(c => ({ name: c, value: sum(rows.filter(x => x.c.category === c), x => x.total) })) } }; }
  if (kind === 'Staff') { const rows = s.staff.map(p => { const x = f.sales.filter(y => y.staffId === p.id); return { p, n: x.length, total: sum(x, y => y.total), d: s.deliveries.filter(d => d.staffId === p.id && d.status === 'Delivered' && inRange(d.date, r)).length }; }); return { head: ['Staff', 'Role', 'Sales recorded', 'Sales value (KES)', 'Deliveries completed'], rows: rows.map(x => [x.p.name, x.p.role, x.n, x.total, x.d]), stats: [['Sales value', kes(f.revenue)], ['Sales recorded', String(f.count)]], donut: { title: 'Sales value by staff', data: rows.map(x => ({ name: x.p.name, value: x.total })) } }; }
  const d = s.deliveries.filter(x => inRange(x.date, r)).sort((a, b) => b.date.localeCompare(a.date));
  return { head: ['Scheduled', 'Customer', 'Location', 'Status', 'Delivery person', 'Fee (KES)', 'Order value (KES)'], rows: d.map(x => [x.date, x.name, x.location, x.status, x.staffId ? staffName(s, x.staffId) : 'Unassigned', x.fee, sum(x.lines, l => l.qty * l.price) + x.fee]), stats: [['Deliveries', String(d.length)], ['Completed', String(d.filter(x => x.status === 'Delivered').length)], ['Cancelled', String(d.filter(x => x.status === 'Cancelled').length)], ['Fees earned', kes(sum(d.filter(x => x.status === 'Delivered'), x => x.fee))]], donut: { title: 'By status', format: num, data: ['Pending', 'Assigned', 'Out for delivery', 'Delivered', 'Cancelled'].map(n => ({ name: n, value: d.filter(x => x.status === n).length })) }, note: 'Filtered by scheduled date; future deliveries appear when the end date includes them.' };
}

export default function Reports() {
  const { s, notify } = useStore();
  const owner = me(s).role === 'owner';
  const kinds = ALL.filter(k => owner || !['Expenses', 'Profit'].includes(k));
  const [kind, setKind] = useState<Kind>('Sales');
  const [range, setRange] = useState<Range>(lastDays(30));
  const [preview, setPreview] = useState<string | null>(null);
  const bad = !range.from || !range.to || range.from > range.to;
  const current = kinds.includes(kind) ? kind : 'Sales';
  const rep = bad ? null : build(s, current, range);
  const filename = `aquafresh-${current.toLowerCase()}-${range.from}-to-${range.to}.csv`;
  const presets: [string, Range][] = [['Today', today()], ['7 days', lastDays(7)], ['30 days', lastDays(30)], ['This month', monthToDate()], ['90 days', lastDays(90)]];
  return <>
    <PageHeader title="Reports" sub="Filter by date, review, then export">
      <button className="btn btn-primary" disabled={!rep?.rows.length} onClick={() => setPreview(toCsv(rep!.head, rep!.rows))}><LuDownload />Export CSV</button>
    </PageHeader>
    <Tabs tabs={kinds} value={current} onChange={setKind} />
    <Card className="mb-4"><div className="flex flex-wrap items-end gap-2">
      <Field label="From"><input className="input" type="date" value={range.from} max={range.to} onChange={e => setRange({ ...range, from: e.target.value })} /></Field>
      <Field label="To"><input className="input" type="date" value={range.to} min={range.from} onChange={e => setRange({ ...range, to: e.target.value })} /></Field>
      {presets.map(([n, p]) => <button key={n} className={'btn ' + (p.from === range.from && p.to === range.to ? 'btn-primary' : 'btn-secondary')} onClick={() => setRange(p)}>{n}</button>)}
    </div>{bad && <p role="alert" className="mt-2 text-rose-600">Choose a start date that is on or before the end date.</p>}</Card>
    {rep && <>
      <Stats>{rep.stats.map(([l, v]) => <Stat key={l} label={l} value={v} />)}</Stats>
      {rep.note && <p className="mb-4 rounded-lg bg-brand-50 p-3 text-brand-900">{rep.note}</p>}
      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        {rep.bar && <Card title="Trend"><BarChart {...rep.bar} /></Card>}
        {rep.donut && <Card title={rep.donut.title}><Donut data={rep.donut.data} format={rep.donut.format} /></Card>}
      </div>
      <Card title={`${current} report · ${fmtDate(range.from)} to ${fmtDate(range.to)}`}>
        <Table key={current} rows={rep.rows.map((r, i) => ({ r, i }))} rowKey={x => String(x.i)} empty="Nothing recorded in this date range."
          cols={rep.head.map((h, i) => ({ h, r: typeof rep.rows[0]?.[i] === 'number', c: (x: { r: (string | number)[] }) => typeof x.r[i] === 'number' ? num(x.r[i] as number) : <span className="block max-w-80 truncate" title={String(x.r[i])}>{x.r[i]}</span> }))} />
      </Card>
    </>}
    {preview !== null && <Modal wide title="CSV export" onClose={() => setPreview(null)}>
      <p className="mb-2 text-slate-600">{rep!.rows.length} rows of demonstration data · {filename}</p>
      <textarea readOnly aria-label="CSV contents" className="input h-56 font-mono !text-xs" value={preview} />
      <div className="mt-3 flex justify-end gap-2">
        <button className="btn btn-secondary" onClick={() => navigator.clipboard?.writeText(preview).then(() => notify('CSV copied.'), () => notify('Copy was blocked. Select the text and copy it.', 'error'))}><LuCopy />Copy</button>
        <button className="btn btn-primary" onClick={() => download(filename, preview).then(() => notify('CSV export requested.'), e => notify(e?.message || 'Download was not completed.', 'error'))}><LuDownload />Download</button>
      </div>
    </Modal>}
  </>;
}
