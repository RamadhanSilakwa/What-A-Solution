import { useState } from 'react';
import { LuUserPlus } from 'react-icons/lu';
import { useStore } from '../store';
import * as A from '../lib/actions';
import { sum } from '../lib/selectors';
import { kes, fmtDateTime } from '../lib/format';
import { PageHeader, Card, Badge, Modal, Form, Search, Filter } from '../components/ui';
import { phoneCheck } from '../components/forms';
import { CLOUD } from '../cloud/config';
import type { Role, Staff as S } from '../types';

export const ROLES: Record<Role, [string, string]> = {
  owner: ['Owner / Admin', 'Everything: finances, reports, settings and staff.'],
  manager: ['Manager', 'Sales, inventory, production, customers, deliveries, operational reports.'],
  attendant: ['Attendant', 'Point of sale, customer registration and everyday stock tasks.'],
};
export default function Staff() {
  const { s, run } = useStore();
  const [edit, setEdit] = useState<S | 'new' | null>(null), [view, setView] = useState<S | null>(null);
  const [q, setQ] = useState(''), [role, setRole] = useState('all');
  const list = s.staff.filter(x => x.name.toLowerCase().includes(q.toLowerCase()) && (role === 'all' || x.role === role));
  const toggle = (x: S) => run(st => {
    if (x.id === st.currentStaffId) throw new Error('You cannot deactivate the account you are using.');
    return { ...st, staff: st.staff.map(y => y.id === x.id ? { ...y, active: !y.active } : y) };
  }, `${x.name} ${x.active ? 'deactivated' : 'activated'}.`);
  if (CLOUD) return <><PageHeader title="Staff" /><Card><p>Staff logins are managed in Supabase for now. See <b>supabase/README.md</b> in the project.</p></Card></>;
  return <>
    <PageHeader title="Staff" sub="Roles are simulated: switch with “Viewing as” at the top"><button className="btn btn-primary" onClick={() => setEdit('new')}><LuUserPlus />Add staff</button></PageHeader>
    <div className="mb-4 grid gap-3 md:grid-cols-3">{Object.entries(ROLES).map(([k, [n, d]]) => <div key={k} className="card !p-4"><b className="text-brand-900">{n}</b><p className="text-xs text-slate-500">{d}</p></div>)}</div>
    <div className="mb-3 flex flex-wrap gap-2"><Search value={q} onChange={setQ} placeholder="Search staff" /><Filter label="Role" value={role} onChange={setRole} options={[['all', 'All roles'], ...Object.entries(ROLES).map(([k, v]) => [k, v[0]] as [string, string])]} /></div>
    {!list.length && <Card><p className="py-8 text-center text-slate-500">No staff match.</p></Card>}
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{list.map(x => { const sales = s.sales.filter(y => y.staffId === x.id); return <Card key={x.id}>
      <div className="flex items-center gap-3"><div className="grid size-10 place-content-center rounded-full bg-brand-100 font-bold text-brand-900">{x.name.split(' ').map(w => w[0]).join('').slice(0, 2)}</div><div className="min-w-0 flex-1"><b>{x.name}</b><div className="text-xs text-slate-500">{x.phone} · {ROLES[x.role][0]}</div></div><Badge>{x.active ? 'Active' : 'Inactive'}</Badge></div>
      <div className="my-3 grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2 text-center"><div><b>{sales.length}</b><div className="text-xs text-slate-500">Sales</div></div><div><b>{kes(sum(sales, y => y.total))}</b><div className="text-xs text-slate-500">Value</div></div><div><b>{s.deliveries.filter(d => d.staffId === x.id && d.status === 'Delivered').length}</b><div className="text-xs text-slate-500">Delivered</div></div></div>
      <div className="flex flex-wrap gap-2"><button className="btn btn-secondary btn-sm" onClick={() => setView(x)}>Activity</button><button className="btn btn-secondary btn-sm" onClick={() => setEdit(x)}>Edit</button><button className="btn btn-secondary btn-sm" onClick={() => toggle(x)}>{x.active ? 'Deactivate' : 'Activate'}</button></div>
    </Card>; })}</div>
    {edit && <Modal title={edit === 'new' ? 'Add staff member' : 'Edit staff member'} onClose={() => setEdit(null)}>
      <Form submit="Save" initial={edit === 'new' ? { role: 'attendant' } : edit as unknown as Record<string, string>} fields={[{ name: 'name', label: 'Full name', required: true }, { name: 'phone', label: 'Phone', type: 'tel', required: true, check: phoneCheck }, { name: 'role', label: 'Role', type: 'select', options: Object.entries(ROLES).map(([k, v]) => [k, v[0]]) }]}
        onSubmit={v => { const id = edit === 'new' ? A.uid() : edit.id; if (run(st => {
          if (id === st.currentStaffId && v.role !== 'owner') throw new Error('You cannot remove your own owner access.');
          const rec: S = { id, name: v.name, phone: v.phone, role: v.role as Role, active: edit === 'new' ? true : edit.active };
          return { ...st, staff: edit === 'new' ? [...st.staff, rec] : st.staff.map(y => y.id === id ? rec : y) };
        }, 'Staff profile saved.')) setEdit(null); }} />
    </Modal>}
    {view && <Modal title={`${view.name}: activity`} onClose={() => setView(null)}>
      {[...s.activities.filter(a => a.staffId === view.id).map(a => ({ id: a.id, date: a.date, text: a.text })), ...s.sales.filter(x => x.staffId === view.id).slice(0, 15).map(x => ({ id: x.id, date: x.date, text: `Sale ${x.no} · ${kes(x.total)}` }))].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 20).map(a => <div key={a.id} className="border-b border-slate-100 py-2"><div>{a.text}</div><div className="text-xs text-slate-500">{fmtDateTime(a.date)}</div></div>)}
      {!s.sales.some(x => x.staffId === view.id) && !s.activities.some(a => a.staffId === view.id) && <p className="text-slate-500">No activity recorded yet.</p>}
    </Modal>}
  </>;
}
