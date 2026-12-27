import { useState } from 'react';
import { LuPackagePlus, LuSlidersHorizontal, LuFlaskConical, LuTriangleAlert } from 'react-icons/lu';
import { useStore, me, staffName } from '../store';
import * as A from '../lib/actions';
import { visibleStock, lowStock, sum, usesSupplier, usesProduction } from '../lib/selectors';
import { kes, num, fmtDateTime } from '../lib/format';
import { PageHeader, Card, Stat, Stats, Table, Badge, Modal, Form, Search, Filter, Tabs } from '../components/ui';
import { METHODS } from '../components/forms';
import type { Method, StockItem } from '../types';

export default function Inventory() {
  const { s, commit } = useStore();
  const role = me(s).role, manage = role !== 'attendant';
  const [tab, setTab] = useState<'Stock levels' | 'Movement history'>('Stock levels');
  const [modal, setModal] = useState<{ kind: 'receive' | 'adjust' | 'damage' | 'fill' | 'min'; item?: StockItem } | null>(null);
  const [q, setQ] = useState(''), [group, setGroup] = useState('All groups'), [type, setType] = useState('All movements');
  const items = visibleStock(s), low = lowStock(s);
  const shown = items.filter(i => i.name.toLowerCase().includes(q.toLowerCase()) && (group === 'All groups' || group === i.group || (group === 'Low stock' && i.qty <= i.min)));
  const name = (id: string) => s.stock.find(i => i.id === id)!;
  const moves = s.movements.filter(m => (type === 'All movements' || m.type === type) && (name(m.itemId).name + m.note).toLowerCase().includes(q.toLowerCase()));
  const options = items.map(i => [i.id, `${i.name} (${num(i.qty)} ${i.unit})`] as [string, string]);
  const close = () => setModal(null);
  const water = name('water');
  return <>
    <PageHeader title="Inventory" sub="Water, containers, bottled stock and packaging">
      <button className="btn btn-primary" onClick={() => setModal({ kind: 'receive' })}><LuPackagePlus />Receive stock</button>
      <button className="btn btn-secondary" onClick={() => setModal({ kind: 'fill' })}><LuFlaskConical />Fill containers</button>
      <button className="btn btn-secondary" onClick={() => setModal({ kind: 'damage' })}><LuTriangleAlert />Damaged / lost</button>
      {manage && <button className="btn btn-secondary" onClick={() => setModal({ kind: 'adjust' })}><LuSlidersHorizontal />Adjust</button>}
    </PageHeader>
    <Stats>
      <Stat label="Purified water" value={num(water.qty) + ' L'} hint={`Minimum ${num(water.min)} L`} />
      <Stat label="Filled containers" value={num(name('filled189').qty + name('filled20').qty)} hint={`${name('empty189').qty + name('empty20').qty} empties on hand`} />
      <Stat label="Low stock items" value={String(low.length)} tone="rose" hint={low.map(i => i.name).slice(0, 2).join(', ') || 'None'} />
      {manage ? <Stat label="Est. stock value" value={kes(sum(items, i => i.qty * i.unitCost))} hint="At estimated unit cost (demo)" /> : <Stat label="Bottled water" value={num(name('b05').qty + name('b1').qty) + ' pcs'} />}
    </Stats>
    <Tabs tabs={['Stock levels', 'Movement history'] as const} value={tab} onChange={t => { setTab(t); setQ(''); }} />
    <Card>
      <div className="mb-3 flex flex-wrap gap-2"><Search value={q} onChange={setQ} placeholder={tab === 'Stock levels' ? 'Search stock items' : 'Search item or note'} />
        {tab === 'Stock levels' ? <Filter label="Group" value={group} onChange={setGroup} options={['All groups', 'Water', 'Containers', 'Bottled', 'Packaging', 'Low stock']} />
          : <Filter label="Movement type" value={type} onChange={setType} options={['All movements', 'Received', 'Production', 'Sale', 'Filled', 'Returned', 'Adjustment', 'Damaged / lost']} />}</div>
      {tab === 'Stock levels' ? <Table rows={shown} page={20} rowKey={i => i.id} empty="No stock items match." cols={[
        { h: 'Item', c: i => <><b>{i.name}</b><div className="text-xs text-slate-500">{i.group}</div></> },
        { h: 'Level', c: i => <div className="w-28"><div className="mb-1 tabular-nums">{num(i.qty)} {i.unit}</div><div className="h-1.5 rounded-full bg-slate-100"><div className={'h-1.5 rounded-full ' + (i.qty <= i.min ? 'bg-rose-500' : 'bg-brand-500')} style={{ width: `${Math.min(100, i.qty / Math.max(1, i.min * 3) * 100)}%` }} /></div></div> },
        { h: 'Status', c: i => <Badge>{i.qty <= i.min ? 'Low stock' : 'OK'}</Badge> }, { h: 'Minimum', r: true, c: i => num(i.min) },
        ...(manage ? [{ h: 'Est. value', r: true, c: (i: StockItem) => kes(i.qty * i.unitCost) }, { h: '', r: true, c: (i: StockItem) => <button className="btn btn-secondary btn-sm" onClick={() => setModal({ kind: 'min', item: i })}>Set minimum</button> }] : []),
      ]} /> : <Table rows={moves} page={15} rowKey={m => m.id} empty="No stock movements match." cols={[
        { h: 'When', c: m => fmtDateTime(m.date) }, { h: 'Item', c: m => name(m.itemId).name }, { h: 'Type', c: m => <Badge tone={m.type === 'Damaged / lost' ? 'red' : m.type === 'Received' || m.type === 'Production' ? 'green' : 'blue'}>{m.type}</Badge> },
        { h: 'Change', r: true, c: m => <b className={m.qty < 0 ? 'text-rose-600' : 'text-emerald-700'}>{m.qty > 0 ? '+' : ''}{num(m.qty)} {name(m.itemId).unit}</b> }, { h: 'Note', c: m => m.note }, { h: 'By', c: m => staffName(s, m.staffId) },
      ]} />}
    </Card>

    {modal?.kind === 'receive' && <Modal title="Receive stock from supplier" onClose={close}>
      {!usesSupplier(s) && <p className="mb-3 text-xs text-slate-500">Own-production mode: use this for raw water and supplies. Purified water comes from production runs.</p>}
      <Form submit="Receive stock" initial={{ method: 'M-Pesa', cost: '0' }} fields={[
        { name: 'item', label: 'Item', type: 'select', options: options.filter(([id]) => !id.startsWith('filled') && (usesSupplier(s) || id !== 'water') && (usesProduction(s) || id !== 'raw')) },
        { name: 'qty', label: 'Quantity', type: 'number', required: true, min: 1 }, { name: 'supplier', label: 'Supplier', required: true },
        { name: 'cost', label: 'Total cost (KES)', type: 'number', min: 0, hint: 'Above zero is also logged as an expense.' }, { name: 'method', label: 'Paid by', type: 'select', options: METHODS },
      ]} onSubmit={v => { commit(st => A.receiveStock(st, v.item, Number(v.qty), v.supplier, Number(v.cost), v.method as Method), 'Stock received.').then(x => x && close()); }} />
    </Modal>}
    {(modal?.kind === 'adjust' || modal?.kind === 'damage') && <Modal title={modal.kind === 'adjust' ? 'Adjust stock' : 'Record damaged or lost stock'} onClose={close}>
      <Form submit="Save" fields={[
        { name: 'item', label: 'Item', type: 'select', options: modal.kind === 'damage' ? [...options].sort((a) => a[0].startsWith('empty') ? -1 : 1) : options },
        { name: 'qty', label: modal.kind === 'adjust' ? 'Change (+ or -)' : 'Quantity damaged or lost', type: 'number', required: true, ...(modal.kind === 'damage' ? { min: 1 } : {}) },
        { name: 'reason', label: 'Reason', type: 'textarea', required: true },
      ]} onSubmit={v => { const d = modal.kind === 'damage'; commit(st => A.adjustStock(st, v.item, d ? -Math.abs(Number(v.qty)) : Number(v.qty), d ? 'Damaged / lost' : 'Adjustment', v.reason), 'Stock updated.').then(x => x && close()); }} />
    </Modal>}
    {modal?.kind === 'fill' && <Modal title="Fill containers" onClose={close}>
      <p className="mb-3 text-slate-600">Turns empty bottles into ready-to-sell containers, using purified water and one seal each.</p>
      <Form submit="Fill" fields={[{ name: 'size', label: 'Size', type: 'select', options: [['189', `18.9 L (${name('empty189').qty} empties)`], ['20', `20 L (${name('empty20').qty} empties)`]] }, { name: 'qty', label: 'How many', type: 'number', required: true, min: 1 }]}
        onSubmit={v => { commit(st => A.fillContainers(st, v.size as '189' | '20', Number(v.qty)), 'Containers filled.').then(x => x && close()); }} />
    </Modal>}
    {modal?.kind === 'min' && <Modal title={`Minimum level: ${modal.item!.name}`} onClose={close}>
      <Form submit="Save" initial={{ min: String(modal.item!.min) }} fields={[{ name: 'min', label: `Alert at or below (${modal.item!.unit})`, type: 'number', required: true, min: 0 }]}
        onSubmit={v => { commit(st => A.setMinimums(st, { [modal.item!.id]: Number(v.min) }), 'Minimum level saved.').then(x => x && close()); }} />
    </Modal>}
  </>;
}
