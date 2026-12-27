import { useEffect, useState, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import { StoreProvider, useStore, me } from './store';
import CloudApp from './cloud/CloudApp';
import { CLOUD } from './cloud/config';
import { Layout, allowed, type PageId } from './components/Layout';
import Overview from './pages/Overview';
import POS from './pages/POS';
import Inventory from './pages/Inventory';
import Production from './pages/Production';
import Customers from './pages/Customers';
import Finance from './pages/Finance';
import Deliveries from './pages/Deliveries';
import Staff from './pages/Staff';
import Maintenance from './pages/Maintenance';
import Reports from './pages/Reports';
import Settings from './pages/Settings';

const VIEWS: Record<PageId, ComponentType<{ go: (p: PageId) => void }>> = { overview: Overview, pos: POS, inventory: Inventory, production: Production, customers: Customers, finance: Finance, deliveries: Deliveries, staff: Staff, maintenance: Maintenance, reports: Reports, 'business-settings': Settings };

function App() {
  const { s } = useStore();
  const [hash, setHash] = useState(() => location.hash.slice(1));
  useEffect(() => { const f = () => setHash(location.hash.slice(1)); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  const pages = allowed(me(s).role);
  const page = pages.find(p => p.id === hash)?.id ?? pages[0].id;
  const go = (p: PageId) => { setHash(p); try { history.replaceState(null, '', '#' + p); } catch { /* sandboxed */ } scrollTo(0, 0); };
  const View = VIEWS[page];
  return <Layout page={page} go={go}><View go={go} /></Layout>;
}
createRoot(document.getElementById('root')!).render(CLOUD ? <CloudApp><App /></CloudApp> : <StoreProvider><App /></StoreProvider>);
