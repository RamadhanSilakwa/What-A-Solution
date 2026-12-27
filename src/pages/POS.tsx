import { useState } from 'react';
import { LuMinus, LuPlus, LuTrash2, LuUserPlus, LuSettings2 } from 'react-icons/lu';
import { useStore, me, customerName, staffName } from '../store';
import * as A from '../lib/actions';
import { sum, balanceByCustomer, paidMap, saleStatus } from '../lib/selectors';
import { kes, fmtDateTime } from '../lib/format';
import { PageHeader, Card, Field, Modal, Table, Badge, Search, Filter, Form } from '../components/ui';
import { CustomerModal, METHODS } from '../components/forms';
import type { Line, Method, Product, Sale } from '../types';

export function Receipt({ sale, onClose }: { sale: Sale; onClose: () => void }) {
  const { s } = useStore();
  const pays = s.payments.filter(p => p.saleId === sale.id), paid = sum(pays, p => p.amount);
  const Row = ({ a, b, bold }: { a: string; b: string; bold?: boolean }) => <div className={'flex justify-between gap-3 ' + (bold ? 'font-bold' : '')}><span>{a}</span><span>{b}</span></div>;
  return <Modal title="Receipt" onClose={onClose}>
    <div className="mx-auto max-w-xs rounded-lg border border-dashed border-slate-300 p-4 font-mono text-xs leading-6">
      <div className="text-center"><b className="text-sm">{s.business.name}</b><div>{s.business.location}</div><div>{s.business.phone}</div></div>
      <hr className="my-2 border-dashed" />
      <Row a={sale.no} b={fmtDateTime(sale.date)} /><div>Customer: {customerName(s, sale.customerId)}</div><div>Served by: {staffName(s, sale.staffId)}</div>
      <hr className="my-2 border-dashed" />
      {sale.lines.map((l, i) => <Row key={i} a={`${l.qty} × ${l.name}${l.filled ? ' (swap)' : ''}`} b={kes(l.qty * l.price)} />)}
      <hr className="my-2 border-dashed" />
      {sale.discount > 0 && <Row a="Discount" b={'-' + kes(sale.discount)} />}
      {sale.fee > 0 && <Row a="Delivery fee" b={kes(sale.fee)} />}
      <Row a="TOTAL" b={kes(sale.total)} bold />
      {pays.map(p => <Row key={p.id} a={`Paid (${p.method}${p.ref ? ' ' + p.ref : ''})`} b={kes(p.amount)} />)}
      <Row a="Balance due" b={kes(sale.total - paid)} bold />
      <hr className="my-2 border-dashed" /><div className="text-center">SIMULATED RECEIPT · DEMO ONLY</div>
    </div>
    <div className="mt-4 flex justify-end"><button className="btn btn-primary" onClick={onClose}>Done</button></div>
  </Modal>;
}

export default function POS() {
  const { s, run, commit, notify } = useStore();
  const [customerId, setCustomer] = useState('');
  const [cart, setCart] = useState<Line[]>([]);
  const [discount, setDiscount] = useState('');
  const [mode, setMode] = useState<'full' | 'part' | 'credit'>('full');
  const [part, setPart] = useState('');
  const [method, setMethod] = useState<Method>('M-Pesa');
  const [ref, setRef] = useState('');
  const [receipt, setReceipt] = useState<Sale | null>(null);
  const [register, setRegister] = useState(false);
  const [pricing, setPricing] = useState(false);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('All statuses');

  const enabled = METHODS.filter(m => s.business.methods[m]);
  const payMethod = enabled.includes(method) ? method : enabled[0] ?? 'Cash';
  const subtotal = sum(cart, l => l.qty * l.price);
  const disc = Number(discount) || 0;
  const total = Math.max(0, subtotal - disc);
  const paid = mode === 'full' ? total : mode === 'credit' ? 0 : Number(part) || 0;
  const debts = balanceByCustomer(s);
  const paidBy = paidMap(s);

  const add = (p: Product) => setCart(c => {
    const i = c.findIndex(l => l.productId === p.id);
    return i >= 0 ? c.map((l, j) => j === i ? { ...l, qty: l.qty + 1 } : l) : [...c, { productId: p.id, name: p.name, qty: 1, price: p.price, litres: p.litres }];
  });
  const setLine = (i: number, patch: Partial<Line>) => setCart(c => c.map((l, j) => j === i ? { ...l, ...patch } : l));
  const stockNote = (p: Product) => p.kind === 'bottled' ? `${s.stock.find(i => i.id === p.stockId)!.qty} in stock` : p.kind === 'bulk' ? '100 L per unit' : `Uses ${p.litres} L`;

  const checkout = async () => {
    if (mode === 'part' && !(paid > 0 && paid < total)) return notify('A part payment must be above zero and less than the total.', 'error');
    let id = '';
    const after = await commit(st => { const r = A.recordSale(st, { customerId: customerId || null, lines: cart, discount: disc, paid, method: payMethod, ref: payMethod === 'M-Pesa' || payMethod === 'Bank' ? ref.trim() : '' }); id = r.sale.id; return r.state; }, 'Sale recorded. Stock updated.');
    if (!after) return;
    setReceipt(after.sales.find(x => x.id === id) ?? null); setCart([]); setDiscount(''); setPart(''); setRef(''); setCustomer(''); setMode('full');
  };

  const history = s.sales.filter(x => (x.no + ' ' + customerName(s, x.customerId)).toLowerCase().includes(q.toLowerCase()) && (status === 'All statuses' || saleStatus(x, paidBy[x.id] ?? 0) === status));

  return <>
    <PageHeader title="Point of Sale" sub="Tap a product to add it to the sale">
      {me(s).role !== 'attendant' && <button className="btn btn-secondary" onClick={() => setPricing(true)}><LuSettings2 />Product prices</button>}
    </PageHeader>
    <div className="grid items-start gap-4 lg:grid-cols-[1fr_380px]">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">{s.products.filter(p => p.active).map(p =>
        <button key={p.id} onClick={() => add(p)} className="card cursor-pointer text-left transition hover:border-brand-500 hover:shadow-md active:scale-95">
          <div className="font-semibold text-brand-950">{p.name}</div><div className="mt-2 text-lg font-bold text-brand-600">{kes(p.price)}</div><div className="text-xs text-slate-500">{stockNote(p)}</div>
        </button>)}</div>
      <Card title="Current sale" action={cart.length > 0 && <button className="btn btn-secondary btn-sm" onClick={() => setCart([])}>Clear</button>}>
        <div className="flex items-end gap-2">
          <div className="flex-1"><Field label="Customer"><select className="input" value={customerId} onChange={e => setCustomer(e.target.value)}>
            <option value="">Walk-in customer</option>{[...s.customers].sort((a, b) => a.name.localeCompare(b.name)).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field></div>
          <button className="btn btn-secondary" aria-label="Register new customer" title="Register new customer" onClick={() => setRegister(true)}><LuUserPlus className="text-base" /></button>
        </div>
        {debts[customerId] > 0 && <p className="mt-2 rounded-lg bg-rose-50 p-2 text-xs text-rose-700">Already owes {kes(debts[customerId])}.</p>}
        <ul className="my-3 divide-y divide-slate-100 border-y border-slate-100">
          {!cart.length && <li className="py-8 text-center text-slate-500">No items yet.</li>}
          {cart.map((l, i) => { const p = s.products.find(x => x.id === l.productId)!; return <li key={l.productId} className="py-2.5">
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1"><div className="truncate font-medium">{l.name}</div><div className="text-xs text-slate-500">{kes(l.price)} each</div></div>
              <button className="btn btn-secondary btn-sm" aria-label="Decrease" onClick={() => l.qty > 1 ? setLine(i, { qty: l.qty - 1 }) : setCart(c => c.filter((_, j) => j !== i))}><LuMinus /></button>
              <input aria-label={`Quantity of ${l.name}`} className="input !w-16 text-center" type="number" min={1} value={l.qty || ''} onChange={e => setLine(i, { qty: Math.floor(Number(e.target.value)) })} />
              <button className="btn btn-secondary btn-sm" aria-label="Increase" onClick={() => setLine(i, { qty: l.qty + 1 })}><LuPlus /></button>
              <b className="w-20 text-right tabular-nums">{kes(l.qty * l.price)}</b>
              <button className="cursor-pointer text-slate-400 hover:text-rose-600" aria-label={`Remove ${l.name}`} onClick={() => setCart(c => c.filter((_, j) => j !== i))}><LuTrash2 /></button>
            </div>
            {p.kind === 'refill' && p.stockId && <label className="mt-1.5 flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={!!l.filled} onChange={e => setLine(i, { filled: e.target.checked })} />Swap for a pre-filled container ({s.stock.find(x => x.id === p.stockId)!.qty} ready)</label>}
          </li>; })}
        </ul>
        <div className="space-y-3">
          <Field label="Discount (KES, optional)"><input className="input" type="number" min={0} value={discount} onChange={e => setDiscount(e.target.value)} placeholder="0" /></Field>
          <div className="space-y-1 rounded-lg bg-slate-50 p-3 tabular-nums">
            <div className="flex justify-between text-slate-600"><span>Subtotal</span><span>{kes(subtotal)}</span></div>
            {disc > 0 && <div className="flex justify-between text-slate-600"><span>Discount</span><span>-{kes(disc)}</span></div>}
            <div className="flex justify-between text-lg font-bold text-brand-950"><span>Total</span><span data-testid="total">{kes(total)}</span></div>
          </div>
          <div className="grid grid-cols-3 gap-1">{([['full', 'Paid in full'], ['part', 'Part paid'], ['credit', 'Credit']] as const).map(([k, l]) =>
            <button key={k} aria-pressed={mode === k} className={'btn ' + (mode === k ? 'btn-primary' : 'btn-secondary')} onClick={() => setMode(k)}>{l}</button>)}</div>
          {mode === 'part' && <Field label="Amount paid now (KES)" hint={`Balance on credit: ${kes(Math.max(0, total - paid))}`}><input className="input" type="number" min={1} value={part} onChange={e => setPart(e.target.value)} /></Field>}
          {mode !== 'credit' && <div className="grid grid-cols-2 gap-2">
            <Field label="Payment method"><select className="input" value={payMethod} onChange={e => setMethod(e.target.value as Method)}>{enabled.map(m => <option key={m}>{m}</option>)}</select></Field>
            {(payMethod === 'M-Pesa' || payMethod === 'Bank') && <Field label="Reference (optional)"><input className="input" value={ref} onChange={e => setRef(e.target.value)} placeholder="Typed by hand" /></Field>}
          </div>}
          {mode !== 'full' && !customerId && <p className="text-xs text-amber-700">Choose or register a customer to sell on credit.</p>}
          <button className="btn btn-primary w-full !py-3 text-base" disabled={!cart.length} onClick={checkout}>Complete sale · {kes(total)}</button>
        </div>
      </Card>
    </div>
    <Card title="Sales history" className="mt-4">
      <div className="mb-3 flex flex-wrap gap-2"><Search value={q} onChange={setQ} placeholder="Search receipt or customer" /><Filter label="Status" value={status} onChange={setStatus} options={['All statuses', 'Paid', 'Part paid', 'Credit']} /></div>
      <Table rows={history} rowKey={x => x.id} empty="No sales match your search." onRow={setReceipt} cols={[
        { h: 'Receipt', c: x => <b>{x.no}</b> }, { h: 'When', c: x => fmtDateTime(x.date) }, { h: 'Customer', c: x => customerName(s, x.customerId) },
        { h: 'Items', c: x => x.lines.map(l => `${l.qty}× ${l.name}`).join(', ') }, { h: 'Status', c: x => <Badge>{saleStatus(x, paidBy[x.id] ?? 0)}</Badge> }, { h: 'Total', r: true, c: x => kes(x.total) },
      ]} />
    </Card>
    {receipt && <Receipt sale={receipt} onClose={() => setReceipt(null)} />}
    {register && <CustomerModal onClose={() => setRegister(false)} onSaved={setCustomer} />}
    {pricing && <Modal title="Product prices" onClose={() => setPricing(false)}>
      <Form submit="Save prices" initial={Object.fromEntries(s.products.map(p => [p.id, String(p.price)]))} fields={s.products.map(p => ({ name: p.id, label: p.name + ' (KES)', type: 'number' as const, required: true, min: 1 }))}
        onSubmit={v => { run(st => ({ ...st, products: st.products.map(p => ({ ...p, price: Number(v[p.id]) })) }), 'Prices updated.'); setCart([]); setPricing(false); }} />
    </Modal>}
  </>;
}
