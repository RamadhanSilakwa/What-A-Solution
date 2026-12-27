// Browser test of Supabase mode against a fake server. Build first with:
//   SUPABASE_URL=https://fake.supabase.test SUPABASE_PUBLISHABLE_KEY=sb_publishable_test npm run build
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 850 } });
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  const db = { members: [], products: [], customers: [] }; let refuse = false, role = 'owner';
  await p.route('https://fake.supabase.test/**', async route => {
    const req = route.request(), u = new URL(req.url()), head = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    const send = (body, status = 200) => route.fulfill({ status, headers: head, contentType: 'application/json', body: JSON.stringify(body) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: head });
    if (u.pathname.endsWith('/token')) return req.postDataJSON().password === 'right' ? send({ access_token: 't', refresh_token: 'r', expires_in: 3600, user: { id: 'u1' } }) : send({ error_description: 'Invalid login credentials' }, 400);
    if (u.pathname.endsWith('/logout')) return send({});
    if (u.pathname.endsWith('/create_business')) { db.members.push({ user_id: 'u1', business_id: 'b1', name: 'Grace', phone: '', role, active: true }); db.products.push({ business_id: 'b1', id: 'r20', name: '20 L refill', price: 110, kind: 'refill', litres: 20, stock_id: 'filled20', empty_id: 'empty20', active: true }); return send('b1'); }
    const table = u.pathname.split('/').pop();
    if (req.method() === 'GET') return send(table === 'businesses' ? [{ name: 'Cloud Water' }] : db[table]);
    if (refuse) return send({ code: '42501', message: 'row-level security' }, 403);
    for (const row of req.postDataJSON()) { const i = db[table].findIndex(x => x.id === row.id); i < 0 ? db[table].push(row) : (db[table][i] = row); }
    return send(null, 201);
  });
  const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
  const seen = t => p.getByText(t).first().waitFor({ timeout: 4000 }).then(() => true, () => false);
  await p.goto('file://' + path.resolve('dist/index.html'));
  await p.fill('[name=email]', 'g@example.test'); await p.fill('[name=password]', 'wrong'); await p.getByRole('button', { name: 'Sign in' }).click(); ok(await seen('Invalid login credentials'), 'wrong password shown');
  await p.fill('[name=email]', 'g@example.test'); await p.fill('[name=password]', 'right'); await p.getByRole('button', { name: 'Sign in' }).click();
  await p.fill('[name=business]', 'Cloud Water'); await p.fill('[name=owner]', 'Grace'); await p.getByRole('button', { name: 'Create business' }).click();
  ok(await seen('Only products and customers are saved'), 'business created and banner shown');
  const register = async (name, phone) => { await p.evaluate(() => location.hash = 'customers'); await p.getByRole('button', { name: 'Register customer' }).first().click(); const d = p.getByRole('dialog'); await d.locator('[name=name]').fill(name); await d.locator('[name=phone]').fill(phone); await d.locator('[name=location]').fill('Ruaka'); await d.getByRole('button', { name: 'Register customer' }).click(); };
  await register('Saved Person', '0712000111'); ok(await seen('Saved Person registered') && db.customers.length === 1, 'customer saved to server');
  await p.reload(); ok(await seen('Saved Person'), 'customer loads again after reload');
  refuse = true; await register('Refused Person', '0712000222'); ok(await seen('Not saved'), 'refusal reported'); ok(!(await p.locator('tbody').getByText('Refused Person').count()), 'refused customer removed from screen'); refuse = false;
  ok(!(await p.evaluate(() => localStorage.getItem('was-cloud-v1:u1'))).includes('0712000111'), 'customer records and phone numbers not cached in the browser');
  await p.getByRole('button', { name: 'Sign out' }).click(); ok(await seen('Sign in'), 'signs out');
  ok(!errors.length, 'no page errors ' + errors.join(' | '));
  await b.close();
})().catch(e => { console.error(e.message); process.exit(1); });
