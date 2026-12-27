/** Maps database rows to app state. Stage 1: business, membership, products and customers. */
import type { State, Product, Customer, Role } from '../types';
import { select, upsert } from './api';
import { seed } from '../data/seed';

export interface Member { user_id: string; business_id: string; name: string; phone: string; role: Role; active: boolean }
export interface Remote { member: Member; business: string; products: Product[]; customers: Customer[] }

const toProduct = (r: any): Product => ({ id: r.id, name: r.name, price: Number(r.price), kind: r.kind, litres: Number(r.litres), stockId: r.stock_id ?? undefined, emptyId: r.empty_id ?? undefined, active: r.active });
const toCustomer = (r: any): Customer => ({ id: r.id, name: r.name, phone: r.phone, location: r.location, category: r.category, delivery: r.delivery, notes: r.notes, createdAt: r.created_on });

/** null when this login does not belong to a business yet. */
export async function load(userId: string): Promise<Remote | null> {
  const [member] = await select<Member>('members', `select=*&user_id=eq.${userId}`);
  if (!member) return null;
  if (!member.active) throw new Error('This account has been deactivated. Ask the business owner.');
  const id = `business_id=eq.${member.business_id}`;
  const [businesses, products, customers] = await Promise.all([
    select<{ name: string }>('businesses', `select=name&id=eq.${member.business_id}`),
    select('products', `select=*&${id}&order=id`),
    select('customers', `select=*&${id}&order=name`),
  ]);
  return { member, business: businesses[0]?.name ?? 'My business', products: products.map(toProduct), customers: customers.map(toCustomer) };
}

/** Saved products and customers come from the database; other modules stay in this browser for now. */
export function cloudState(remote: Remote, cached: State | null): State {
  const demo = seed();
  const base: State = cached ?? { ...demo, sales: [], payments: [], expenses: [], deliveries: [], activities: [], movements: [], production: [], maintenance: [], tests: [], seq: 1001, business: { ...demo.business, phone: '', email: '', location: '', openingCash: 0 } };
  const m = remote.member;
  return { ...base, business: { ...base.business, name: remote.business }, products: remote.products, customers: remote.customers, currentStaffId: m.user_id, staff: [{ id: m.user_id, name: m.name, phone: m.phone, role: m.role, active: true }] };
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
