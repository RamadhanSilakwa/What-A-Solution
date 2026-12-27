import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { StoreProvider } from '../store';
import { Form, Card } from '../components/ui';
import { currentUser, signIn, signOut, rpc } from './api';
import { load, cloudState, push, server, type Remote } from './data';
import type { State } from '../types';

const Screen = ({ title, children }: { title: string; children: ReactNode }) => <div className="mx-auto mt-16 max-w-md p-4">
  <div className="mb-4 text-center text-2xl font-extrabold text-brand-950">What A <span className="text-brand-500">Solution</span></div>
  <Card title={title}>{children}</Card>
</div>;

export default function CloudApp({ children }: { children: ReactNode }) {
  const [userId, setUser] = useState(() => currentUser()?.id ?? null);
  const [remote, setRemote] = useState<Remote | null | undefined>(undefined);
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    if (!userId) return;
    setError(''); setRemote(undefined);
    try { setRemote(await load(userId)); } catch (e) { setError((e as Error).message); if (!currentUser()) setUser(null); }
  }, [userId]);
  useEffect(() => { refresh(); }, [refresh]);
  const api = useMemo(() => remote ? server(remote.member) : undefined, [remote]);
  const leave = async () => { await signOut(); setUser(null); setRemote(undefined); setError(''); };
  const fail = (e: Error) => setError(e.message);

  if (!userId) return <Screen title="Sign in">
    {error && <p role="alert" className="mb-3 rounded-lg bg-rose-50 p-2 text-rose-700">{error}</p>}
    <Form submit="Sign in" fields={[{ name: 'email', label: 'Email', type: 'email', required: true }, { name: 'password', label: 'Password', type: 'password', required: true }]}
      onSubmit={v => { setError(''); signIn(v.email, v.password).then(() => setUser(currentUser()!.id), fail); }} />
  </Screen>;
  if (error && !remote) return <Screen title="Could not open your business"><p role="alert" className="mb-3 text-rose-700">{error}</p><div className="flex gap-2"><button className="btn btn-primary" onClick={refresh}>Try again</button><button className="btn btn-secondary" onClick={leave}>Sign out</button></div></Screen>;
  if (remote === undefined) return <Screen title="Loading…"><p className="text-slate-500">Fetching your business.</p></Screen>;
  if (remote === null) return <Screen title="Set up your business">
    {error && <p role="alert" className="mb-3 text-rose-700">{error}</p>}
    <p className="mb-3 text-slate-600">You will be the owner. Staff joining an existing business should ask the owner to add them instead.</p>
    <Form submit="Create business" fields={[{ name: 'business', label: 'Business name', required: true }, { name: 'owner', label: 'Your name', required: true }]}
      onSubmit={v => { rpc('create_business', { business_name: v.business, owner_name: v.owner }).then(refresh, fail); }} />
    <button className="btn btn-secondary btn-sm mt-3" onClick={leave}>Sign out</button>
  </Screen>;

  const key = 'was-cloud-v1:' + userId;
  return <StoreProvider key={userId} storageKey={key}
    initial={(cached: State | null) => cloudState(remote, cached)}
    sync={(a, b) => push(a, b, remote.member.business_id)} server={api}>
    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-amber-100 px-4 py-1.5 text-center text-xs text-amber-900 lg:pl-64">
      <span>Saved to Supabase: customers, products, sales, payments, stock and production. Expenses, deliveries and maintenance are still only in this browser.</span>
      <button className="cursor-pointer font-semibold underline" onClick={leave}>Sign out</button>
    </div>
    {children}
  </StoreProvider>;
}
