import { useState, type ReactNode } from 'react';
import { LuLayoutDashboard, LuShoppingCart, LuPackage, LuFactory, LuUsers, LuWallet, LuTruck, LuUserCog, LuWrench, LuChartBar, LuSettings, LuMenu, LuX, LuCircleCheck, LuCircleAlert, LuDroplets } from 'react-icons/lu';
import { useStore, me } from '../store';
import type { Role } from '../types';
import { lowStock } from '../lib/selectors';
import { CLOUD } from '../cloud/config';

export const PAGES = [
  { id: 'overview', label: 'Overview', icon: LuLayoutDashboard, roles: ['owner', 'manager'] },
  { id: 'pos', label: 'Point of Sale', icon: LuShoppingCart, roles: ['owner', 'manager', 'attendant'] },
  { id: 'inventory', label: 'Inventory', icon: LuPackage, roles: ['owner', 'manager', 'attendant'] },
  { id: 'production', label: 'Water Production', icon: LuFactory, roles: ['owner', 'manager'] },
  { id: 'customers', label: 'Customers', icon: LuUsers, roles: ['owner', 'manager', 'attendant'] },
  { id: 'finance', label: 'Finance & Expenses', icon: LuWallet, roles: ['owner'] },
  { id: 'deliveries', label: 'Deliveries', icon: LuTruck, roles: ['owner', 'manager'] },
  { id: 'staff', label: 'Staff', icon: LuUserCog, roles: ['owner'] },
  { id: 'maintenance', label: 'Maintenance', icon: LuWrench, roles: ['owner', 'manager'] },
  { id: 'reports', label: 'Reports', icon: LuChartBar, roles: ['owner', 'manager'] },
  { id: 'business-settings', label: 'Settings', icon: LuSettings, roles: ['owner'] },
] as const;
export type PageId = (typeof PAGES)[number]['id'];
export const allowed = (role: Role) => PAGES.filter(p => (p.roles as readonly string[]).includes(role));

export function Layout({ page, go, children }: { page: PageId; go: (p: PageId) => void; children: ReactNode }) {
  const { s, run, toasts } = useStore();
  const [open, setOpen] = useState(false);
  const user = me(s), low = lowStock(s).length, pending = s.deliveries.filter(d => d.status === 'Pending').length;
  const nav = <nav className="flex h-full flex-col bg-brand-950 text-slate-300">
    <div className="flex items-center justify-between px-5 py-5">
      <div><div className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-white"><LuDroplets className="text-cyan-400" />What A <span className="-ml-1 text-cyan-400">Solution</span></div><div className="text-[11px] text-slate-400">by Labores.Global · prototype</div></div>
      <button className="text-xl lg:hidden" aria-label="Close menu" onClick={() => setOpen(false)}><LuX /></button>
    </div>
    <ul className="flex-1 space-y-0.5 overflow-y-auto px-3">{allowed(user.role).map(p => <li key={p.id}>
      <a href={'#' + p.id} aria-current={page === p.id ? 'page' : undefined} onClick={e => { e.preventDefault(); go(p.id); setOpen(false); }}
        className={'flex items-center gap-3 rounded-lg px-3 py-2.5 font-medium ' + (page === p.id ? 'bg-cyan-500/15 text-white ring-1 ring-cyan-400/30' : 'hover:bg-white/5')}>
        <p.icon className={'text-lg ' + (page === p.id ? 'text-cyan-300' : '')} />{p.label}
        {p.id === 'inventory' && low > 0 && <span className="ml-auto rounded-full bg-amber-400 px-1.5 text-[11px] font-bold text-slate-900">{low}</span>}
        {p.id === 'deliveries' && pending > 0 && <span className="ml-auto rounded-full bg-cyan-400 px-1.5 text-[11px] font-bold text-slate-900">{pending}</span>}
      </a></li>)}</ul>
    <div className="border-t border-white/10 px-5 py-3 text-[11px] text-slate-400">{CLOUD ? 'Connected to Supabase.' : 'All figures are fictional demonstration data.'}</div>
  </nav>;
  return <div className={'min-h-dvh lg:pl-60 ' + (s.prefs.compact ? 'compact' : '')}>
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 lg:block">{nav}</aside>
    {open && <div className="fixed inset-0 z-40 lg:hidden"><div className="absolute inset-0 bg-slate-900/50" onClick={() => setOpen(false)} /><aside className="relative h-full w-64">{nav}</aside></div>}
    <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-slate-200 bg-white/95 px-4 py-2.5 backdrop-blur sm:px-6">
      <button className="btn btn-secondary !px-2 lg:hidden" aria-label="Open menu" onClick={() => setOpen(true)}><LuMenu className="text-lg" /></button>
      <div className="min-w-0 flex-1"><div className="truncate font-semibold text-brand-950">{s.business.name}</div><div className="truncate text-xs text-slate-500">{new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}{CLOUD ? '' : ' · Demo data'}</div></div>
      <label className="flex items-center gap-2"><span className="hidden text-xs text-slate-500 sm:inline">Viewing as</span>
        <select aria-label="Viewing as" className="input !w-auto max-w-44 !py-1.5" value={user.id} onChange={e => {
          const u = s.staff.find(x => x.id === e.target.value)!;
          run(st => ({ ...st, currentStaffId: u.id }), `Now viewing as ${u.name} (${u.role})`);
          if (!allowed(u.role).some(p => p.id === page)) go(allowed(u.role)[0].id);
        }}>{s.staff.filter(x => CLOUD ? x.id === s.currentStaffId : x.active).map(x => <option key={x.id} value={x.id}>{x.name.split(' ')[0]} · {x.role === 'owner' ? 'Owner' : x.role === 'manager' ? 'Manager' : 'Attendant'}</option>)}</select>
      </label>
    </header>
    <main className="mx-auto max-w-7xl p-4 sm:p-6">{children}</main>
    <div aria-live="polite" className="pointer-events-none fixed inset-x-3 bottom-3 z-50 flex flex-col items-end gap-2">{toasts.map(t =>
      <div key={t.id} className={'flex max-w-sm items-start gap-2 rounded-lg px-4 py-3 text-white shadow-lg ' + (t.kind === 'ok' ? 'bg-brand-900' : 'bg-rose-700')}>
        {t.kind === 'ok' ? <LuCircleCheck className="mt-0.5 shrink-0" /> : <LuCircleAlert className="mt-0.5 shrink-0" />}{t.text}</div>)}</div>
  </div>;
}
