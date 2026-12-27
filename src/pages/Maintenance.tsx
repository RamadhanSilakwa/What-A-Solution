import { useState } from 'react';
import { LuPlus, LuFlaskConical, LuBell, LuInfo } from 'react-icons/lu';
import { useStore, me } from '../store';
import * as A from '../lib/actions';
import { sum } from '../lib/selectors';
import { kes, fmtDate, dayKey, addDays } from '../lib/format';
import { PageHeader, Card, Badge, Modal, Form, Table } from '../components/ui';
import { METHODS } from '../components/forms';
import type { Equipment, Method, WaterTest } from '../types';

const TYPES = ['Filtration system', 'Water pump', 'Reverse osmosis', 'Storage tank', 'Other purification'];
const STATUSES = ['Operational', 'Needs attention', 'Out of service'];
export default function Maintenance() {
  const { s, run } = useStore();
  const owner = me(s).role === 'owner';
  const [modal, setModal] = useState<{ kind: 'equipment' | 'service' | 'history'; eq?: Equipment } | { kind: 'test'; test?: WaterTest } | null>(null);
  const soon = dayKey(addDays(14));
  const due = s.equipment.filter(e => e.next <= soon).sort((a, b) => a.next.localeCompare(b.next));
  const close = () => setModal(null);
  return <>
    <PageHeader title="Maintenance & Water Quality" sub="Equipment service schedule and test records">
      <button className="btn btn-primary" onClick={() => setModal({ kind: 'equipment' })}><LuPlus />Add equipment</button>
      <button className="btn btn-secondary" onClick={() => setModal({ kind: 'test' })}><LuFlaskConical />Record water test</button>
    </PageHeader>
    {due.length > 0 && <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-4"><b className="flex items-center gap-2 text-amber-800"><LuBell />Maintenance reminders (next 14 days)</b><ul className="mt-2 space-y-1">{due.map(e => <li key={e.id}>{e.name}: <b className={e.next < dayKey() ? 'text-rose-700' : ''}>{e.next < dayKey() ? 'overdue since' : 'due'} {fmtDate(e.next)}</b></li>)}</ul></div>}
    <div className="mb-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">{s.equipment.map(e => <Card key={e.id}>
      <div className="flex justify-between gap-2"><div><b>{e.name}</b><div className="text-xs text-slate-500">{e.type}</div></div><Badge>{e.status}</Badge></div>
      <dl className="my-3 grid grid-cols-2 gap-2"><div><dt className="text-xs text-slate-500">Last service</dt><dd>{e.last ? fmtDate(e.last) : 'Never'}</dd></div><div><dt className="text-xs text-slate-500">Next scheduled</dt><dd className={e.next < dayKey() ? 'font-bold text-rose-600' : ''}>{fmtDate(e.next)}</dd></div><div><dt className="text-xs text-slate-500">Maintenance spend</dt><dd>{kes(sum(s.maintenance.filter(m => m.equipmentId === e.id), m => m.cost))}</dd></div></dl>
      <p className="mb-3 text-xs text-slate-600">{e.notes || 'No notes.'}</p>
      <div className="flex gap-2"><button className="btn btn-primary btn-sm" onClick={() => setModal({ kind: 'service', eq: e })}>Log maintenance</button><button className="btn btn-secondary btn-sm" onClick={() => setModal({ kind: 'equipment', eq: e })}>Edit</button><button className="btn btn-secondary btn-sm" onClick={() => setModal({ kind: 'history', eq: e })}>History</button></div>
    </Card>)}</div>
    <Card title="Water quality test records">
      <p className="mb-3 flex items-start gap-2 rounded-lg bg-brand-50 p-3 text-brand-900"><LuInfo className="mt-0.5 shrink-0" />Manually entered records. They are not automated laboratory verification and do not certify that water is safe to drink.</p>
      <Table rows={[...s.tests].sort((a, b) => b.date.localeCompare(a.date))} rowKey={t => t.id} empty="No tests recorded yet." cols={[
        { h: 'Date', c: t => fmtDate(t.date) }, { h: 'Sample point', c: t => t.point }, { h: 'pH', r: true, c: t => t.ph || '—' }, { h: 'TDS (ppm)', r: true, c: t => t.tds || '—' }, { h: 'Result (as entered)', c: t => <Badge>{t.result}</Badge> }, { h: 'Notes', c: t => t.notes || '—' },
        { h: '', r: true, c: t => <button className="btn btn-secondary btn-sm" onClick={() => setModal({ kind: 'test', test: t })}>Edit</button> },
      ]} />
    </Card>
    {modal?.kind === 'equipment' && <Modal title={modal.eq ? 'Edit equipment' : 'Add equipment'} onClose={close}>
      <Form submit="Save" initial={modal.eq as unknown as Record<string, string> ?? { next: dayKey(addDays(90)) }} fields={[{ name: 'name', label: 'Equipment name', required: true }, { name: 'type', label: 'Type', type: 'select', options: TYPES }, { name: 'next', label: 'Next maintenance', type: 'date', required: true }, { name: 'status', label: 'Status', type: 'select', options: STATUSES }, { name: 'notes', label: 'Notes', type: 'textarea' }]}
        onSubmit={v => { const rec = { ...v, id: modal.eq?.id ?? A.uid(), last: modal.eq?.last ?? '' } as unknown as Equipment; run(st => ({ ...st, equipment: modal.eq ? st.equipment.map(e => e.id === rec.id ? rec : e) : [...st.equipment, rec] }), 'Equipment saved.'); close(); }} />
    </Modal>}
    {modal?.kind === 'service' && <Modal title={`Log maintenance: ${modal.eq!.name}`} onClose={close}>
      <Form submit="Save record" initial={{ date: dayKey(), next: dayKey(addDays(90)), cost: '0', status: 'Operational', method: 'M-Pesa' }} fields={[{ name: 'date', label: 'Date done', type: 'date', required: true }, { name: 'next', label: 'Next due', type: 'date', required: true }, { name: 'cost', label: 'Cost (KES)', type: 'number', min: 0, required: true, hint: owner ? 'Also added to expenses.' : 'Logged as a business expense.' }, { name: 'method', label: 'Paid by', type: 'select', options: METHODS }, { name: 'status', label: 'Status now', type: 'select', options: STATUSES }, { name: 'notes', label: 'What was done', type: 'textarea', required: true }]}
        onSubmit={v => { if (run(st => {
          if (v.date > dayKey()) throw new Error('Date done cannot be in the future.');
          if (v.next <= v.date) throw new Error('Next due date must be after the date done.');
          const cost = Number(v.cost), eq = modal.eq!;
          const n = cost > 0 ? A.addExpense(st, { date: v.date, category: 'Equipment maintenance', amount: cost, description: `${eq.name}: ${v.notes}`, method: v.method as Method }) : st;
          return { ...n, maintenance: [{ id: A.uid(), equipmentId: eq.id, date: v.date, cost, notes: v.notes }, ...n.maintenance], equipment: n.equipment.map(e => e.id === eq.id ? { ...e, last: v.date > e.last ? v.date : e.last, next: v.next, status: v.status as Equipment['status'] } : e) };
        }, 'Maintenance logged.')) close(); }} />
    </Modal>}
    {modal?.kind === 'history' && <Modal title={`History: ${modal.eq!.name}`} onClose={close}>
      {s.maintenance.filter(m => m.equipmentId === modal.eq!.id).map(m => <div key={m.id} className="flex justify-between gap-3 border-b border-slate-100 py-2"><div>{m.notes}<div className="text-xs text-slate-500">{fmtDate(m.date)}</div></div><b>{kes(m.cost)}</b></div>)}
      {!s.maintenance.some(m => m.equipmentId === modal.eq!.id) && <p className="text-slate-500">No maintenance logged yet.</p>}
    </Modal>}
    {modal?.kind === 'test' && <Modal title={modal.test ? 'Edit test record' : 'Record water test'} onClose={close}>
      <p className="mb-3 text-xs text-slate-500">Enter what your tester or laboratory reported. The app does not verify it.</p>
      <Form submit="Save test" initial={modal.test ? Object.fromEntries(Object.entries(modal.test).map(([k, v]) => [k, String(v || '')])) : { date: dayKey(), result: 'Awaiting result' }} fields={[{ name: 'date', label: 'Test date', type: 'date', required: true }, { name: 'point', label: 'Sample point', required: true }, { name: 'ph', label: 'pH (optional)', type: 'number', min: 0, check: v => Number(v) > 14 ? 'pH is between 0 and 14.' : null }, { name: 'tds', label: 'TDS ppm (optional)', type: 'number', min: 0 }, { name: 'result', label: 'Result', type: 'select', options: ['Awaiting result', 'Pass', 'Fail'] }, { name: 'notes', label: 'Notes', type: 'textarea' }]}
        onSubmit={v => { const rec = { ...v, id: modal.test?.id ?? A.uid(), ph: Number(v.ph), tds: Number(v.tds) } as unknown as WaterTest; if (run(st => { if (rec.date > dayKey()) throw new Error('Test date cannot be in the future.'); return { ...st, tests: modal.test ? st.tests.map(t => t.id === rec.id ? rec : t) : [rec, ...st.tests] }; }, 'Test record saved.')) close(); }} />
    </Modal>}
  </>;
}
