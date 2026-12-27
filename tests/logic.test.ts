import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seed } from '../src/data/seed';
import * as A from '../src/lib/actions';
import { figures, today, balanceByCustomer, outstanding, cashBalance } from '../src/lib/selectors';
import { toCsv } from '../src/lib/csv';

const qty = (s: ReturnType<typeof seed>, id: string) => s.stock.find(i => i.id === id)!.qty;
const line = (s: ReturnType<typeof seed>, id: string, n: number, filled = false) => { const p = s.products.find(x => x.id === id)!; return { productId: id, name: p.name, qty: n, price: p.price, litres: p.litres, filled }; };

test('cash sale lowers water and seals, raises cash', () => {
  const a = seed(), b = A.recordSale(a, { customerId: null, lines: [line(a, 'r20', 3)], discount: 30, paid: 300, method: 'Cash', ref: '' }).state;
  assert.equal(qty(b, 'water'), qty(a, 'water') - 60);
  assert.equal(qty(b, 'caps'), qty(a, 'caps') - 3);
  assert.equal(cashBalance(b), cashBalance(a) + 300);
});
test('credit sale is revenue but not cash; repayment is cash but not revenue', () => {
  const a = seed(), b = A.recordSale(a, { customerId: 'c7', lines: [line(a, 'r189', 2)], discount: 0, paid: 0, method: 'Cash', ref: '' }).state;
  assert.equal(figures(b, today()).revenue, figures(a, today()).revenue + 200);
  assert.equal(figures(b, today()).collected, figures(a, today()).collected);
  assert.equal(outstanding(b), outstanding(a) + 200);
  const owed = balanceByCustomer(b).c7, c = A.recordPayment(b, 'c7', owed, 'M-Pesa', '');
  assert.equal(balanceByCustomer(c).c7, undefined);
  assert.equal(figures(c, today()).revenue, figures(b, today()).revenue);
  assert.equal(cashBalance(c), cashBalance(b) + owed);
  assert.throws(() => A.recordPayment(c, 'c7', 1, 'Cash', ''));
});
test('invalid sales are refused', () => {
  const a = seed();
  assert.throws(() => A.recordSale(a, { customerId: null, lines: [line(a, 'r10', 1)], discount: 0, paid: 0, method: 'Cash', ref: '' }), /registered customer/);
  assert.throws(() => A.recordSale(a, { customerId: null, lines: [line(a, 'b1', 9999)], discount: 0, paid: 9999 * 50, method: 'Cash', ref: '' }), /Not enough/);
});
test('swap sale moves a filled container out and an empty in', () => {
  const a = seed(), b = A.recordSale(a, { customerId: null, lines: [line(a, 'r189', 2, true)], discount: 0, paid: 200, method: 'Cash', ref: '' }).state;
  assert.equal(qty(b, 'filled189'), qty(a, 'filled189') - 2);
  assert.equal(qty(b, 'empty189'), qty(a, 'empty189') + 2);
  assert.equal(qty(b, 'water'), qty(a, 'water'));
});
test('production, filling and delivery flows', () => {
  let s = seed();
  const water = qty(s, 'water');
  s = A.recordProduction(s, { date: today().from, raw: 1000, output: 700, activities: [], notes: '' });
  assert.equal(qty(s, 'water'), water + 700);
  s = A.fillContainers(s, '189', 10);
  assert.equal(qty(s, 'water'), water + 700 - 189);
  assert.throws(() => A.completeDelivery(s, 'd3', 400, 'Cash', ''), /out for delivery/);
  assert.throws(() => A.updateDelivery(s, 'd3', 'Out for delivery'), /Assign/);
  s = A.updateDelivery(s, 'd3', 'Assigned', 's4');
  s = A.updateDelivery(s, 'd3', 'Out for delivery');
  s = A.completeDelivery(s, 'd3', 400, 'M-Pesa', '');
  assert.equal(s.sales[0].total, 400);
  assert.equal(s.deliveries.find(d => d.id === 'd3')!.status, 'Delivered');
});
test('csv neutralises formulas and quotes commas', () => assert.equal(toCsv(['a'], [['=1+1'], ['x,y'], [-5]]), "a\r\n'=1+1\r\n\"x,y\"\r\n-5"));
