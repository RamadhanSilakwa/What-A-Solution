/** Pure business rules. Each takes a State and returns a new one, or throws with a user-readable message. */
import type { State, Line, Method, Sale, Customer, Expense, Delivery, DeliveryStatus, MovementType, Production } from '../types';
import { balanceBySale, sum } from './selectors';
import { dayKey, kes, num } from './format';

export const uid = () => Math.random().toString(36).slice(2, 10);
const now = () => new Date().toISOString();
const log = (s: State, text: string): State => ({ ...s, activities: [{ id: uid(), date: now(), staffId: s.currentStaffId, text }, ...s.activities].slice(0, 300) });

const queue = (s: State, fn: string, args: Record<string, unknown>): State => ({ ...s, pending: [...(s.pending ?? []), { fn, args }] });

/** Apply signed stock changes, refusing to go below zero, and record each movement. */
function move(s: State, changes: { itemId: string; qty: number; type: MovementType; note: string }[]): State {
  const delta: Record<string, number> = {};
  for (const c of changes) delta[c.itemId] = (delta[c.itemId] ?? 0) + c.qty;
  for (const [id, d] of Object.entries(delta)) {
    const item = s.stock.find(i => i.id === id);
    if (!item) throw new Error('Stock item not found.');
    if (item.qty + d < -1e-9) throw new Error(`Not enough ${item.name.toLowerCase()}: ${num(item.qty)} ${item.unit} in stock, ${num(-d)} needed.`);
  }
  return {
    ...s,
    stock: s.stock.map(i => delta[i.id] ? { ...i, qty: Math.round((i.qty + delta[i.id]) * 100) / 100 } : i),
    movements: [...changes.filter(c => c.qty !== 0).map(c => ({ ...c, id: uid(), date: now(), staffId: s.currentStaffId })), ...s.movements],
  };
}

function consumption(s: State, lines: Line[], ref: string) {
  const out: { itemId: string; qty: number; type: MovementType; note: string }[] = [];
  const add = (itemId: string, qty: number, type: MovementType = 'Sale') => out.push({ itemId, qty, type, note: ref });
  for (const l of lines) {
    const p = s.products.find(x => x.id === l.productId);
    if (!p) throw new Error('Product not found.');
    if (p.kind === 'bottled') add(p.stockId!, -l.qty);
    else if (l.filled && p.stockId) { add(p.stockId, -l.qty); add(p.emptyId!, l.qty, 'Returned'); }
    else { add('water', -l.qty * l.litres); if (p.kind === 'refill') add('caps', -l.qty); }
  }
  return out;
}

export interface SaleInput { customerId: string | null; lines: Line[]; discount: number; paid: number; method: Method; ref: string; fee?: number; deliveryId?: string }
export function recordSale(s: State, i: SaleInput): { state: State; sale: Sale } {
  if (!i.lines.length) throw new Error('Add at least one product.');
  if (i.lines.some(l => !(l.qty > 0) || !Number.isInteger(l.qty))) throw new Error('Quantities must be whole numbers above zero.');
  const gross = sum(i.lines, l => l.qty * l.price), fee = i.fee ?? 0;
  if (i.discount < 0 || i.discount > gross) throw new Error('Discount must be between zero and the subtotal.');
  const total = gross - i.discount + fee;
  if (i.paid < 0 || i.paid > total) throw new Error('Amount paid must be between zero and the total.');
  if (i.paid < total && !i.customerId) throw new Error('Credit and part payments need a registered customer.');
  if (i.paid > 0 && !s.business.methods[i.method]) throw new Error(`${i.method} is turned off in Settings.`);
  const no = `AF-${s.seq}`;
  const sale: Sale = { id: uid(), no, date: now(), customerId: i.customerId, lines: i.lines, discount: i.discount, fee, total, staffId: s.currentStaffId, deliveryId: i.deliveryId };
  let n = move(s, consumption(s, i.lines, no));
  n = { ...n, seq: n.seq + 1, sales: [sale, ...n.sales] };
  if (i.paid > 0) n = { ...n, payments: [{ id: uid(), date: sale.date, saleId: sale.id, customerId: i.customerId, amount: i.paid, method: i.method, ref: i.ref, staffId: s.currentStaffId }, ...n.payments] };
  n = queue(n, 'record_sale', { sale_id: sale.id, customer: i.customerId, lines: i.lines, discount: i.discount, fee, paid: i.paid, method: i.method, ref: i.ref, delivery: i.deliveryId ?? null, expected_total: total });
  return { state: log(n, `Recorded sale ${no} (${kes(total)}${i.paid < total ? `, ${kes(total - i.paid)} on credit` : ''})`), sale };
}

/** Customer pays off debt; oldest unpaid sales are settled first. */
export function recordPayment(s: State, customerId: string, amount: number, method: Method, ref: string): State {
  const bal = balanceBySale(s);
  const open = s.sales.filter(x => x.customerId === customerId && bal[x.id] > 0).sort((a, b) => a.date.localeCompare(b.date));
  const owed = sum(open, x => bal[x.id]);
  if (!(amount > 0)) throw new Error('Enter an amount above zero.');
  if (amount > owed) throw new Error(`This customer only owes ${kes(owed)}.`);
  let left = amount; const pays = [];
  for (const x of open) {
    if (left <= 0) break;
    const a = Math.min(left, bal[x.id]); left -= a;
    pays.push({ id: uid(), date: now(), saleId: x.id, customerId, amount: a, method, ref, staffId: s.currentStaffId });
  }
  const c = s.customers.find(x => x.id === customerId)!;
  return log(queue({ ...s, payments: [...pays, ...s.payments] }, 'record_payment', { customer: customerId, amount, method, ref }), `Received ${kes(amount)} from ${c.name} by ${method}`);
}

export function saveCustomer(s: State, c: Customer): State {
  const digits = (p: string) => p.replace(/\D/g, '').slice(-9);
  if (s.customers.some(x => x.id !== c.id && digits(x.phone) === digits(c.phone))) throw new Error('A customer with this phone number already exists.');
  const exists = s.customers.some(x => x.id === c.id);
  const n = { ...s, customers: exists ? s.customers.map(x => x.id === c.id ? c : x) : [c, ...s.customers] };
  return log(n, `${exists ? 'Updated' : 'Registered'} customer ${c.name}`);
}

export function addExpense(s: State, e: Omit<Expense, 'id' | 'staffId'>): State {
  if (!(e.amount > 0)) throw new Error('Enter an amount above zero.');
  if (e.date > dayKey()) throw new Error('Expense date cannot be in the future.');
  return log({ ...s, expenses: [{ ...e, id: uid(), staffId: s.currentStaffId }, ...s.expenses] }, `Added ${e.category.toLowerCase()} expense of ${kes(e.amount)}`);
}

export function receiveStock(s: State, itemId: string, qty: number, supplier: string, cost: number, method: Method): State {
  if (!(qty > 0)) throw new Error('Enter a quantity above zero.');
  if (cost < 0) throw new Error('Cost cannot be negative.');
  const item = s.stock.find(i => i.id === itemId)!;
  let n = queue(move(s, [{ itemId, qty, type: 'Received', note: `From ${supplier}` }]), 'move_stock', { item: itemId, change: qty, kind: 'Received', why: `From ${supplier}` });
  if (cost > 0) n = addExpense(n, { date: dayKey(), category: item.group === 'Water' ? 'Water supply' : 'Packaging', amount: cost, description: `${num(qty)} ${item.unit} ${item.name} from ${supplier}`, method });
  return log(n, `Received ${num(qty)} ${item.unit} of ${item.name} from ${supplier}`);
}

export function adjustStock(s: State, itemId: string, change: number, type: 'Adjustment' | 'Damaged / lost', reason: string): State {
  if (!change) throw new Error('Enter a change other than zero.');
  const item = s.stock.find(i => i.id === itemId)!;
  return log(queue(move(s, [{ itemId, qty: change, type, note: reason }]), 'move_stock', { item: itemId, change, kind: type, why: reason }), `${type}: ${change > 0 ? '+' : ''}${num(change)} ${item.unit} ${item.name}`);
}

export function fillContainers(s: State, size: '189' | '20', qty: number): State {
  if (!(qty > 0) || !Number.isInteger(qty)) throw new Error('Enter a whole number of containers.');
  const litres = size === '189' ? 18.9 : 20, note = `Filled ${qty} × ${litres} L`;
  return log(queue(move(s, [
    { itemId: `empty${size}`, qty: -qty, type: 'Filled', note }, { itemId: `filled${size}`, qty, type: 'Filled', note },
    { itemId: 'water', qty: -qty * litres, type: 'Filled', note }, { itemId: 'caps', qty: -qty, type: 'Filled', note },
  ]), 'fill_containers', { size, how_many: qty }), note + ' containers');
}

export function recordProduction(s: State, p: Omit<Production, 'id' | 'staffId'>): State {
  if (s.business.model === 'supplier') throw new Error('Production is off for supplier-sourced businesses.');
  if (!(p.raw > 0)) throw new Error('Enter the raw water processed.');
  if (p.output < 0 || p.output > p.raw) throw new Error('Purified output must be between zero and the raw water processed.');
  if (p.date > dayKey()) throw new Error('Production date cannot be in the future.');
  const note = `Production run ${p.date}`;
  const n = move(s, [{ itemId: 'raw', qty: -p.raw, type: 'Production', note }, { itemId: 'water', qty: p.output, type: 'Production', note }]);
  return log(queue({ ...n, production: [{ ...p, id: uid(), staffId: s.currentStaffId }, ...n.production] }, 'record_production', { run_date: p.date, raw: p.raw, output: p.output, activities: p.activities, notes: p.notes }), `Produced ${num(p.output)} L from ${num(p.raw)} L raw water`);
}

export function createDelivery(s: State, d: Omit<Delivery, 'id' | 'status' | 'saleId'>): State {
  if (!d.lines.length || d.lines.some(l => !(l.qty > 0) || !Number.isInteger(l.qty))) throw new Error('Add at least one product with a whole quantity.');
  if (d.fee < 0) throw new Error('Delivery fee cannot be negative.');
  if (d.date < dayKey()) throw new Error('Schedule the delivery for today or later.');
  const status: DeliveryStatus = d.staffId ? 'Assigned' : 'Pending';
  return log({ ...s, deliveries: [{ ...d, id: uid(), status }, ...s.deliveries] }, `Created delivery for ${d.name}`);
}

export function updateDelivery(s: State, id: string, status: DeliveryStatus, staffId?: string): State {
  const d = s.deliveries.find(x => x.id === id)!;
  if (d.status === 'Delivered' || d.status === 'Cancelled') throw new Error('This delivery is already closed.');
  if (status === 'Delivered') throw new Error('Use "Mark delivered" so the sale and payment are recorded.');
  const who = staffId ?? d.staffId;
  if ((status === 'Assigned' || status === 'Out for delivery') && !who) throw new Error('Assign a delivery person first.');
  return log({ ...s, deliveries: s.deliveries.map(x => x.id === id ? { ...x, status, staffId: status === 'Pending' ? '' : who } : x) }, `Delivery for ${d.name}: ${status.toLowerCase()}`);
}

export function completeDelivery(s: State, id: string, paid: number, method: Method, ref: string): State {
  const d = s.deliveries.find(x => x.id === id)!;
  if (d.status !== 'Out for delivery') throw new Error('Mark the delivery as out for delivery first.');
  const { state, sale } = recordSale(s, { customerId: d.customerId, lines: d.lines, discount: 0, fee: d.fee, paid, method, ref, deliveryId: d.id });
  return log({ ...state, deliveries: state.deliveries.map(x => x.id === id ? { ...x, status: 'Delivered', saleId: sale.id } : x) }, `Delivered order to ${d.name}`);
}

export function setMinimums(s: State, levels: Record<string, number>): State {
  if (Object.values(levels).some(v => !(v >= 0))) throw new Error('Minimum levels cannot be negative.');
  return s.stock.filter(i => i.id in levels && levels[i.id] !== i.min).reduce((n, i) => queue({ ...n, stock: n.stock.map(x => x.id === i.id ? { ...x, min: levels[i.id] } : x) }, 'set_min', { item: i.id, level: levels[i.id] }), s);
}
