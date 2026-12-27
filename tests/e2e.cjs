const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1360, height: 900 } });
  const errors = []; p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && errors.push(m.text()));
  const url = 'file://' + path.resolve('dist/index.html');
  await p.goto(url);
  const shot = n => p.screenshot({ path: `/tmp/shots/${n}.png`, fullPage: true });
  const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
  const nav = async n => { await p.locator('aside >> visible=true').getByRole('link', { name: new RegExp('^' + n) }).click(); };
  const toast = async t => ok(await p.getByText(t, { exact: false }).last().isVisible(), 'toast: ' + t);
  const state = () => p.evaluate(() => JSON.parse(localStorage.getItem('was-prototype-v1')));
  for (const n of ['Overview','Point of Sale','Inventory','Water Production','Customers','Finance','Deliveries','Staff','Maintenance','Reports','Settings']) {
    await nav(n); ok(await p.locator('main h1').isVisible(), 'opens ' + n); await shot(n.replace(/\W+/g, '-'));
    const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(over <= 0, `no sideways scroll ${n} (${over})`);
  }
  // sale
  await nav('Point of Sale'); let a = await state();
  await p.getByRole('button', { name: /20 L refill/ }).click(); await p.getByRole('button', { name: 'Increase' }).click();
  await p.getByRole('button', { name: /^Complete sale/ }).click(); await shot('receipt');
  ok(await p.getByRole('dialog', { name: 'Receipt' }).isVisible(), 'receipt shows'); await p.getByRole('button', { name: 'Done' }).click();
  let z = await state(); ok(z.sales.length === a.sales.length + 1 && z.stock[0].qty === a.stock[0].qty - 40, 'sale recorded and stock reduced');
  // credit for walk-in refused
  await p.getByRole('button', { name: /10 L refill/ }).click(); await p.getByRole('button', { name: 'Credit', exact: true }).click(); await p.getByRole('button', { name: /^Complete sale/ }).click(); await toast('need a registered customer');
  // register from POS
  await p.getByRole('button', { name: 'Register new customer' }).click();
  const d = p.getByRole('dialog'); await d.getByRole('button', { name: 'Register customer' }).click(); ok(await d.getByText('This field is required.').first().isVisible(), 'customer validation');
  await d.locator('[name=name]').fill('Test Person'); await d.locator('[name=phone]').fill('0799 123 456'); await d.locator('[name=location]').fill('Ruaka'); await d.getByRole('button', { name: 'Register customer' }).click();
  await p.getByRole('button', { name: /^Complete sale/ }).click(); await p.getByRole('button', { name: 'Done' }).click();
  await nav('Customers'); await p.getByRole('searchbox').fill('Test Person'); ok((await p.locator('tbody tr').count()) === 1, 'customer search');
  await p.locator('tbody tr').first().click(); await shot('profile'); await p.getByRole('button', { name: 'Record payment' }).click(); await p.getByRole('dialog').last().getByRole('button', { name: 'Record payment' }).click(); await toast('Payment recorded');
  await p.getByRole('button', { name: 'Close' }).click();
  await p.getByRole('searchbox').fill('zzzz'); ok(await p.getByText('No customers match').isVisible(), 'empty state');
  // expense
  await nav('Finance'); a = await state(); await p.getByRole('button', { name: 'Record expense' }).click();
  await p.locator('[role=dialog] [name=amount]').fill('500'); await p.locator('[role=dialog] [name=description]').fill('Test'); await p.getByRole('button', { name: 'Save expense' }).click();
  ok((await state()).expenses.length === a.expenses.length + 1, 'expense added');
  for (const t of ['Expenses','Payments','Outstanding']) { await p.getByRole('tab', { name: t }).click(); await shot('fin-' + t); }
  // delivery
  await nav('Deliveries'); const card = p.locator('[data-testid=delivery]').filter({ hasText: 'Mary Njeri' });
  await card.getByRole('combobox').selectOption('s4'); await card.getByRole('button', { name: 'Dispatch' }).click(); await card.getByRole('button', { name: 'Mark delivered' }).click();
  await p.getByRole('button', { name: 'Confirm delivered' }).click(); await toast('Delivery completed');
  await p.getByRole('button', { name: 'New delivery' }).click(); await p.locator('[role=dialog] select').first().selectOption('c4'); await p.locator('[role=dialog] [name=qty]').fill('2'); await p.getByRole('button', { name: 'Create delivery' }).click(); await toast('Delivery created');
  // inventory, production
  await nav('Inventory'); await p.getByRole('button', { name: 'Fill containers' }).click(); await p.locator('[role=dialog] [name=qty]').fill('2'); await p.getByRole('button', { name: 'Fill', exact: true }).click(); await toast('Containers filled');
  await p.getByRole('tab', { name: 'Movement history' }).click(); await shot('movements');
  await nav('Water Production'); await p.locator('[name=raw]').fill('100'); await p.locator('[name=output]').fill('200'); await p.getByRole('button', { name: 'Save production run' }).click(); await toast('must be between zero');
  await p.getByRole('button', { name: /Supplier sourced/ }).click(); ok(!(await p.getByText('Record production', { exact: true }).isVisible()), 'supplier mode hides production'); await shot('supplier'); await p.getByRole('button', { name: /^Hybrid/ }).click();
  // reports
  await nav('Reports'); for (const t of ['Expenses','Profit','Inventory','Production','Customers','Staff','Deliveries','Sales']) { await p.getByRole('tab', { name: t }).click(); await shot('rep-' + t); }
  await p.getByRole('button', { name: 'Export CSV' }).click(); ok((await p.getByLabel('CSV contents').inputValue()).startsWith('Receipt,'), 'csv preview'); await p.getByRole('button', { name: 'Close' }).click();
  // persistence, roles
  a = await state(); await p.reload(); ok((await state()).sales.length === a.sales.length, 'persists after reload');
  await p.getByLabel('Viewing as').selectOption('s3'); ok((await p.locator('aside >> visible=true').getByRole('link').count()) === 3, 'attendant sees 3 modules'); await shot('attendant');
  await p.getByLabel('Viewing as').selectOption('s2'); await nav('Overview'); ok(!(await p.getByText('Est. net earnings').isVisible()), 'manager has no profit card');
  await p.getByLabel('Viewing as').selectOption('s1');
  // mobile and tablet
  for (const [w, h] of [[390, 844], [820, 1100]]) {
    await p.setViewportSize({ width: w, height: h });
    for (const id of ['overview','pos','inventory','production','customers','finance','deliveries','staff','maintenance','reports','business-settings']) {
      await p.evaluate(i => location.hash = i, id); await p.waitForTimeout(50);
      const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (over > 0) ok(false, `${w}px ${id} overflows ${over}`);
      if (['overview','pos','deliveries'].includes(id)) await shot(`${w}-${id}`);
    }
    ok(true, 'checked width ' + w);
  }
  await p.setViewportSize({ width: 390, height: 844 }); await p.getByRole('button', { name: 'Open menu' }).click(); await shot('390-menu'); await nav('Inventory'); ok(await p.locator('main h1').innerText() === 'Inventory', 'mobile menu navigates');
  ok(errors.length === 0, 'console errors: ' + errors.slice(0, 5).join(' | '));
  await b.close();
})().catch(e => { console.error(e.message); process.exit(1); });
