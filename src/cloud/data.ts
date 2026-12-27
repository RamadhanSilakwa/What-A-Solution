/** Maps database rows to app state. Stages 1 and 2. */
import type { State, Product, Customer, Role, Op } from '../types';
import { select, upsert, rpc } from './api';
import { seed } from '../data/seed';

export interface Member { user_id: string; business_id: string; name: string; phone: string; role: Role; active: boolean }
/** Everything the server holds for one business. */
export type Records = Pick<State, 'products' | 'customers' | 'stock' | 'movements' | 'sales' | 'payments' | 'production' | 'staff'>;
export interface Remote { member: Member; business: string; records: Records }

const toProduct = (r: any): Product => ({ id: r.id, name: r.name, price: Number(r.price), kind: r.kind, litres: Number(r.litres), stockId: r.stock_id ?? undefined, emptyId: r.empty_id ?? undefined, active: r.active });
const toCustomer = (r: any): Customer => ({ id: r.id, name: r.name, phone: r.phone, location: r.location, category: r.category, delivery: r.delivery, notes: r.notes, createdAt: r.created_on });

async function records(businessId: string): Promise<Records> {
  const id = `business_id=eq.${businessId}`, latest = `select=*&${id}&order=created_at.desc,id`;
  // parents are read after their children, so a sale made meanwhile is never missing for its payment
  const payments = await select<any>('payments', latest);
  const [products, customers, stock, movements, sales, production, staff] = await Promise.all([
    select('products', `select=*&${id}&order=id`), select('customers', `select=*&${id}&order=name,id`),
    select<any>('stock_items', `select=*&${id}&order=id`), select<any>('stock_movements', latest),
    select<any>('sales', latest), select<any>('production_runs', `select=*&${id}&order=run_date.desc,id`),
    rpc('staff_names', {}) as Promise<any[]>,
  ]);
  const order = ['water', 'raw', 'filled189', 'filled20', 'empty189', 'empty20', 'b05', 'b1', 'caps', 'labels'];
  return {
    products: products.map(toProduct), customers: customers.map(toCustomer),
    stock: stock.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)).map(r => ({ id: r.id, name: r.name, group: r.grp, unit: r.unit, qty: Number(r.qty), min: Number(r.min), unitCost: Number(r.unit_cost) })),
    movements: movements.map(r => ({ id: r.id, date: r.created_at, itemId: r.item_id, qty: Number(r.qty), type: r.type, note: r.note, staffId: r.staff_id })),
    sales: sales.map(r => ({ id: r.id, no: r.no, date: r.created_at, customerId: r.customer_id, lines: r.lines, discount: Number(r.discount), fee: Number(r.fee), total: Number(r.total), staffId: r.staff_id, deliveryId: r.delivery_id ?? undefined })),
    payments: payments.map(r => ({ id: r.id, date: r.created_at, saleId: r.sale_id, customerId: r.customer_id, amount: Number(r.amount), method: r.method, ref: r.ref, staffId: r.staff_id })),
    production: production.map(r => ({ id: r.id, date: r.run_date, raw: Number(r.raw), output: Number(r.output), activities: r.activities, notes: r.notes, staffId: r.staff_id })),
    staff: staff.map(r => ({ id: r.user_id, name: r.name, phone: '', role: r.role, active: r.active })),
  };
}

export function server(member: Member) {
  return {
    send: async (ops: Op[]) => { for (const o of ops) await rpc(o.fn, o.args); },
    fetch: () => records(member.business_id),
  };
}

/** null when this login does not belong to a business yet. */
export async function load(userId: string): Promise<Remote | null> {
  const [member] = await select<Member>('members', `select=*&user_id=eq.${userId}&order=user_id`);
  if (!member) return null;
  if (!member.active) throw new Error('This account has been deactivated. Ask the business owner.');
  const [businesses, data] = await Promise.all([
    select<{ name: string }>('businesses', `select=name&id=eq.${member.business_id}&order=id`),
    records(member.business_id),
  ]);
  return { member, business: businesses[0]?.name ?? 'My business', records: data };
}

/** The database is the source of truth; expenses, deliveries and maintenance stay in this browser for now. */
export function cloudState(remote: Remote, cached: State | null): State {
  const demo = seed();
  const base: State = cached ?? { ...demo, expenses: [], deliveries: [], activities: [], maintenance: [], tests: [], business: { ...demo.business, phone: '', email: '', location: '', openingCash: 0 } };
  return { ...base, ...remote.records, business: { ...base.business, name: remote.business }, currentStaffId: remote.member.user_id };
}

/** Sends changed products and customers. Returns null when there is nothing to send. */
export function push(prev: State, next: State, businessId: string): Promise<unknown> | null {
  const changed = <T extends { id: string }>(a: T[], b: T[]) => { const old = new Map(a.map(x => [x.id, x])); return b.filter(x => old.get(x.id) !== x && JSON.stringify(old.get(x.id)) !== JSON.stringify(x)); };
  const products = changed(prev.products, next.products), customers = changed(prev.customers, next.customers);
  if (!products.length && !customers.length) return null;
  return Promise.all([
    products.length && upsert('products', products.map(p => ({ business_id: businessId, id: p.id, name: p.name, price: p.price, kind: p.kind, litres: p.litres, stock_id: p.stockId ?? null, empty_id: p.emptyId ?? null, active: p.active })), 'business_id,id'),
    customers.length && upsert('customers', customers.map(c => ({ business_id: businessId, id: c.id, name: c.name, phone: c.phone, location: c.location, category: c.category, delivery: c.delivery, notes: c.notes, created_on: c.createdAt })), 'business_id,id'),
  ]).catch(e => { throw e.code === '23505' ? new Error('A customer with this phone number already exists.') : e.status === 403 || e.code === '42501' ? new Error('Your role is not allowed to make this change.') : e; });
}
