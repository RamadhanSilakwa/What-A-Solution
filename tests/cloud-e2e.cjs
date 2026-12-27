// Browser test of Supabase mode. A small stand-in for Supabase's API runs the app's requests against the
// real migrations on a throwaway local PostgreSQL. Run with: bash tests/cloud-e2e.sh
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const path = require('path');
const U = '00000000-0000-0000-0000-000000000001';
const sql = (q, asUser = true) => execFileSync('psql', ['-h', process.env.PGDIR, '-p', '5499', '-d', 'postgres', '-qtA', '-v', 'ON_ERROR_STOP=1', '-c', (asUser ? `set role authenticated; set test.uid='${U}'; ` : '') + q], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const lit = v => v === null || v === undefined ? 'null' : typeof v === 'number' || typeof v === 'boolean' ? String(v)
  : Array.isArray(v) && v.every(x => typeof x === 'string') ? `array[${v.map(lit).join(',')}]::text[]`
  : typeof v === 'object' ? `${lit(JSON.stringify(v))}::jsonb` : `'${v.replace(/'/g, "''")}'`;
const name = x => { if (!/^\w+$/.test(x)) throw new Error('bad name ' + x); return x; };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 850 } });
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.route('https://fake.supabase.test/**', async route => {
    const req = route.request(), u = new URL(req.url()), head = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    const send = (body, status = 200) => route.fulfill({ status, headers: head, contentType: 'application/json', body: body === '' ? '' : typeof body === 'string' ? body : JSON.stringify(body) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: head });
    if (u.pathname.endsWith('/token')) return req.postDataJSON().password === 'right' ? send({ access_token: 't', refresh_token: 'r', expires_in: 3600, user: { id: U } }) : send({ error_description: 'Invalid login credentials' }, 400);
    if (u.pathname.endsWith('/logout')) return send({});
    const last = name(u.pathname.split('/').pop());
    try {
      if (u.pathname.includes('/rpc/')) {
        const args = Object.entries(req.postDataJSON()).map(([k, v]) => `${name(k)} => ${lit(v)}`).join(', ');
        return send(last === 'staff_names' ? sql(`select coalesce(json_agg(t),'[]') from public.staff_names() t`) : JSON.stringify(sql(`select public.${last}(${args})`)));
      }
      if (req.method() === 'GET') {
        const where = [...u.searchParams].filter(([, v]) => v.startsWith('eq.')).map(([k, v]) => `${name(k)} = ${lit(v.slice(3))}`);
        const order = (u.searchParams.get('order') || '').split(',').filter(Boolean).map(o => { const [c, d] = o.split('.'); return name(c) + (d === 'desc' ? ' desc' : ''); });
        return send(sql(`select coalesce(json_agg(t),'[]') from (select * from public.${last}${where.length ? ' where ' + where.join(' and ') : ''}${order.length ? ' order by ' + order : ''} limit ${+u.searchParams.get('limit') || 1000} offset ${+u.searchParams.get('offset') || 0}) t`));
      }
      const keys = u.searchParams.get('on_conflict').split(',').map(name);
      for (const row of req.postDataJSON()) {
        const cols = Object.keys(row).map(name);
        sql(`insert into public.${last} (${cols}) values (${cols.map(c => lit(row[c]))}) on conflict (${keys}) do update set ${cols.map(c => `${c}=excluded.${c}`)}`);
      }
      return send('', 201);
    } catch (e) {
      const msg = String(e.stderr || e.message).match(/ERROR:\s+(.*)/)?.[1] ?? String(e.stderr || e.message);
      return send({ message: msg }, 400);
    }
  });
  const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
  const seen = t => p.getByText(t).first().waitFor({ timeout: 8000 }).then(() => true, () => false);
  const go = h => p.evaluate(x => location.hash = x, h);
  const dlg = () => p.getByRole('dialog');
  const val = q => sql(q, false);
  await p.goto('file://' + path.resolve('dist/index.html'));
  await p.fill('[name=email]', 'g@example.test'); await p.fill('[name=password]', 'wrong'); await p.getByRole('button', { name: 'Sign in' }).click(); ok(await seen('Invalid login credentials'), 'wrong password shown');
  await p.fill('[name=email]', 'g@example.test'); await p.fill('[name=password]', 'right'); await p.getByRole('button', { name: 'Sign in' }).click();
  await p.fill('[name=business]', 'Cloud Water'); await p.fill('[name=owner]', 'Grace'); await p.getByRole('button', { name: 'Create business' }).click();
  ok(await seen('Saved to Supabase'), 'business created');
  await go('customers'); await p.getByRole('button', { name: 'Register customer' }).first().click();
  await dlg().locator('[name=name]').fill('Saved Person'); await dlg().locator('[name=phone]').fill('0712000111'); await dlg().locator('[name=location]').fill('Ruaka'); await dlg().getByRole('button', { name: 'Register customer' }).click();
  ok(await seen('Saved Person registered') && val('select count(*) from customers') === '1', 'customer saved');
  // no stock yet: sale refused, no receipt
  await go('pos'); await p.getByRole('button', { name: /20 L refill/ }).click(); await p.getByRole('button', { name: /^Complete sale/ }).click();
  ok(await seen('Not enough purified water') && !(await dlg().count()), 'sale without stock refused, no receipt');
  // opening stock
  await go('inventory'); await p.getByRole('button', { name: 'Adjust' }).click(); await dlg().locator('[name=qty]').fill('500'); await dlg().locator('[name=reason]').fill('Opening'); await dlg().getByRole('button', { name: 'Save' }).click();
  ok(await seen('Stock updated') && val(`select qty from stock_items where id='water'`) === '500.00', 'opening stock saved');
  await p.getByRole('button', { name: 'Receive stock' }).click(); await dlg().locator('[name=item]').selectOption('caps'); await dlg().locator('[name=qty]').fill('100'); await dlg().locator('[name=supplier]').fill('PackCo'); await dlg().getByRole('button', { name: 'Receive stock' }).click();
  ok(await seen('Stock received') && val(`select qty from stock_items where id='caps'`) === '100.00', 'stock received');
  await p.getByRole('button', { name: 'Set minimum' }).first().click(); await dlg().locator('[name=min]').fill('250'); await dlg().getByRole('button', { name: 'Save' }).click();
  ok(await seen('Minimum level saved') && val(`select min from stock_items where id='water'`) === '250.00', 'minimum saved');
  // credit sale, then someone else changes stock, then repayment
  await go('pos'); await p.locator('main select').first().selectOption({ label: 'Saved Person' }); await p.getByRole('button', { name: /20 L refill/ }).click(); await p.getByRole('button', { name: 'Credit', exact: true }).click();
  val(`update stock_items set qty = 300 where id='water'`);
  await p.getByRole('button', { name: /^Complete sale/ }).click();
  ok(await seen('AF-1001') && await seen('SIMULATED RECEIPT'), 'receipt shows the server receipt number');
  ok(val('select count(*) from sales') === '1' && val(`select qty from stock_items where id='water'`) === '280.00', 'sale saved, stock reduced from the server figure');
  await dlg().getByRole('button', { name: 'Done' }).click();
  await go('customers'); await p.locator('tbody tr').first().click(); await dlg().getByRole('button', { name: 'Record payment' }).click(); await dlg().last().getByRole('button', { name: 'Record payment' }).click();
  ok(await seen('Payment recorded') && val('select sum(amount) from payments') === '110.00', 'repayment saved');
  await go('production'); await p.locator('[name=raw]').fill('100'); await p.locator('[name=output]').fill('70'); val(`update stock_items set qty = 1000 where id='raw'`); await p.reload();
  await p.locator('[name=raw]').fill('100'); await p.locator('[name=output]').fill('70'); await p.getByRole('button', { name: 'Save production run' }).click();
  ok(await seen('Production recorded') && val('select count(*) from production_runs') === '1', 'production saved');
  // delivery: booked in the browser, sale saved on the server
  await go('deliveries'); await p.getByRole('button', { name: 'New delivery' }).click(); await dlg().locator('select').first().selectOption({ label: 'Saved Person' }); await dlg().locator('[name=product]').selectOption('r10'); await dlg().locator('[name=qty]').fill('2'); await dlg().locator('[name=staff]').selectOption(U); await dlg().getByRole('button', { name: 'Create delivery' }).click();
  await p.getByRole('button', { name: 'Dispatch' }).click(); await p.getByRole('button', { name: 'Mark delivered' }).click(); await dlg().getByRole('button', { name: 'Confirm delivered' }).click();
  ok(await seen('Delivery completed') && val('select total from sales where delivery_id is not null') === '200.00', 'delivery sale saved with fee');
  await p.reload(); await go('pos'); ok(await seen('AF-1002'), 'sales load again after reload');
  const cache = await p.evaluate(u => localStorage.getItem('was-cloud-v1:' + u), U);
  ok(!cache.includes('0712000111') || JSON.parse(cache).customers.length === 0, 'customers, sales and payments not cached');
  await go('reports'); ok(await seen('KES 310'), 'reports use server sales');
  await p.getByRole('button', { name: 'Sign out' }).click(); ok(await seen('Sign in'), 'signs out');
  ok(!errors.length, 'no page errors ' + errors.join(' | '));
  await b.close();
})().catch(e => { console.error(e.message); process.exit(1); });
