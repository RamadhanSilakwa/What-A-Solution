import { useState } from 'react';
import { LuBanknote, LuReceipt, LuTrendingUp, LuDroplet, LuWaves, LuHandCoins, LuTruck, LuArrowRightLeft, LuShoppingCart, LuUserPlus, LuPlus, LuTriangleAlert } from 'react-icons/lu';
import { useStore, me, staffName, customerName } from '../store';
import { figures, today, outstanding, lowStock, buckets, byProduct, sum, paidMap, saleStatus, lastDays, inRange } from '../lib/selectors';
import { kes, num, fmtDateTime, dayKey } from '../lib/format';
import { PageHeader, Card, Stat, Stats, Table, Badge, Tabs } from '../components/ui';
import { BarChart, Donut, PALETTE } from '../components/charts';
import { CustomerModal, ExpenseModal, METHODS } from '../components/forms';
import type { PageId } from '../components/Layout';

export default function Overview({ go }: { go: (p: PageId) => void }) {
  const { s } = useStore();
  const owner = me(s).role === 'owner';
  const [period, setPeriod] = useState(s.prefs.chartPeriod);
  const [modal, setModal] = useState<'expense' | 'customer' | null>(null);
  const t = figures(s, today());
  const paid = paidMap(s);
  const data = buckets(period).map(b => ({ label: b.label, sales: sum(s.sales.filter(x => inRange(x.date, b)), x => x.total), cash: sum(s.payments.filter(x => inRange(x.date, b)), x => x.amount) }));
  const methods = METHODS.map(m => ({ name: m, value: sum(t.payments.filter(p => p.method === m), p => p.amount) })).concat({ name: 'Unpaid (credit)' as never, value: t.creditUnpaid });
  const top = byProduct(figures(s, lastDays(30)).sales).slice(0, 5);
  const low = lowStock(s);
  const water = s.stock.find(i => i.id === 'water')!;
  const open = s.deliveries.filter(d => ['Pending', 'Assigned', 'Out for delivery'].includes(d.status));
  return <>
    <PageHeader title="Overview" sub="How the business is doing today">
      <button className="btn btn-primary" onClick={() => go('pos')}><LuShoppingCart />Record sale</button>
      {owner && <button className="btn btn-secondary" onClick={() => setModal('expense')}><LuPlus />Add expense</button>}
      <button className="btn btn-secondary" onClick={() => setModal('customer')}><LuUserPlus />Register customer</button>
    </PageHeader>
    <Stats>
      <Stat label="Sales today" value={kes(t.revenue)} hint={`${kes(t.collected)} money received today`} icon={<LuBanknote />} />
      {owner && <Stat label="Expenses today" value={kes(t.expenses)} hint={`${t.expensesList.length} entries`} icon={<LuReceipt />} tone="amber" />}
      {owner && <Stat label="Est. net earnings" value={kes(t.profit)} hint={`Sales minus expenses. Cash movement: ${kes(t.cashFlow)}`} icon={<LuTrendingUp />} tone={t.profit >= 0 ? 'emerald' : 'rose'} />}
      <Stat label="Litres sold today" value={num(t.litres) + ' L'} icon={<LuDroplet />} />
      <Stat label="Purified water in stock" value={num(water.qty) + ' L'} hint={water.qty <= water.min ? 'Below minimum level' : `Minimum ${num(water.min)} L`} icon={<LuWaves />} tone={water.qty <= water.min ? 'rose' : 'brand'} />
      <Stat label="Customer debts" value={kes(outstanding(s))} hint="All unpaid balances" icon={<LuHandCoins />} tone="rose" />
      <Stat label="Pending deliveries" value={String(open.length)} hint={`${open.filter(d => d.date <= dayKey()).length} due today or overdue · not yet delivered`} icon={<LuTruck />} tone="amber" />
      <Stat label="Transactions today" value={String(t.count)} icon={<LuArrowRightLeft />} />
    </Stats>
    <div className="grid gap-4 lg:grid-cols-3">
      <Card title="Revenue overview" className="lg:col-span-2" action={<div className="-mb-4"><Tabs tabs={['daily', 'weekly', 'monthly'] as const} value={period} onChange={setPeriod} /></div>}>
        <BarChart data={data} series={[{ key: 'sales', name: 'Sales (incl. credit)', color: PALETTE[2] }, { key: 'cash', name: 'Money received', color: PALETTE[1] }]} />
      </Card>
      <Card title="Today's sales by payment"><Donut data={methods} /></Card>
      <Card title="Recent transactions" className="lg:col-span-2" action={<button className="btn btn-secondary btn-sm" onClick={() => go('pos')}>New sale</button>}>
        <Table rows={s.sales.slice(0, 6)} page={6} rowKey={x => x.id} empty="No sales yet. Record your first sale in Point of Sale." cols={[
          { h: 'Receipt', c: x => <><b>{x.no}</b><div className="text-xs text-slate-500">{fmtDateTime(x.date)}</div></> },
          { h: 'Customer', c: x => customerName(s, x.customerId) },
          { h: 'Status', c: x => <Badge>{saleStatus(x, paid[x.id] ?? 0)}</Badge> },
          { h: 'Total', r: true, c: x => <b>{kes(x.total)}</b> },
        ]} />
      </Card>
      <Card title="Low stock alerts" action={<button className="btn btn-secondary btn-sm" onClick={() => go('inventory')}>Inventory</button>}>
        {!s.prefs.showAlerts ? <p className="text-slate-500">Alerts are hidden in Settings.</p> : !low.length ? <p className="text-slate-500">All stock is above minimum levels.</p> :
          <ul className="space-y-2">{low.map(i => <li key={i.id} className="flex items-center gap-2 rounded-lg bg-amber-50 p-2.5"><LuTriangleAlert className="text-amber-600" /><span className="flex-1">{i.name}</span><b>{num(i.qty)} {i.unit}</b><span className="text-xs text-slate-500">min {num(i.min)}</span></li>)}</ul>}
      </Card>
      <Card title="Top selling products (30 days)" className="lg:col-span-2">
        {!top.length ? <p className="text-slate-500">No sales in the last 30 days.</p> : <ul className="space-y-3">{top.map(p => <li key={p.name}>
          <div className="mb-1 flex justify-between gap-2"><span>{p.name}</span><span className="tabular-nums"><b>{kes(p.value)}</b> <span className="text-slate-500">· {num(p.units)} sold</span></span></div>
          <div className="h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-brand-500" style={{ width: `${p.value / top[0].value * 100}%` }} /></div></li>)}</ul>}
      </Card>
      <Card title="Recent activity"><ul className="space-y-3">{s.activities.slice(0, 6).map(a => <li key={a.id} className="border-l-2 border-brand-100 pl-3"><div>{a.text}</div><div className="text-xs text-slate-500">{staffName(s, a.staffId)} · {fmtDateTime(a.date)}</div></li>)}</ul></Card>
    </div>
    {modal === 'expense' && <ExpenseModal onClose={() => setModal(null)} />}
    {modal === 'customer' && <CustomerModal onClose={() => setModal(null)} />}
  </>;
}
