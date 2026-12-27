/** Forms used from more than one page. */
import { useStore } from '../store';
import { Form, Modal } from './ui';
import * as A from '../lib/actions';
import type { Category, Customer, ExpenseCategory, Method } from '../types';
import { dayKey, validPhone } from '../lib/format';

export const CATEGORIES: Category[] = ['Walk-in', 'Household', 'Office', 'Wholesale', 'Regular delivery'];
export const EXPENSE_CATEGORIES: ExpenseCategory[] = ['Rent', 'Electricity', 'Staff salaries', 'Water supply', 'Packaging', 'Transportation', 'Equipment maintenance', 'Water testing', 'Miscellaneous'];
export const METHODS: Method[] = ['Cash', 'M-Pesa', 'Bank', 'Other'];
export const phoneCheck = (v: string) => validPhone(v) ? null : 'Use a Kenyan number, e.g. 0712 345 678.';

export function CustomerModal({ customer, onClose, onSaved }: { customer?: Customer; onClose: () => void; onSaved?: (id: string) => void }) {
  const { run } = useStore();
  return <Modal title={customer ? 'Edit customer' : 'Register customer'} onClose={onClose}>
    <Form submit={customer ? 'Save changes' : 'Register customer'} initial={customer as unknown as Record<string, string>} fields={[
      { name: 'name', label: 'Customer name', required: true }, { name: 'phone', label: 'Phone number', type: 'tel', required: true, check: phoneCheck },
      { name: 'location', label: 'Location', required: true }, { name: 'category', label: 'Category', type: 'select', options: CATEGORIES },
      { name: 'delivery', label: 'Delivery information', type: 'textarea' }, { name: 'notes', label: 'Notes', type: 'textarea' },
    ]} onSubmit={v => {
      const id = customer?.id ?? A.uid();
      if (!run(s => A.saveCustomer(s, { ...(v as unknown as Customer), id, createdAt: customer?.createdAt ?? dayKey() }), customer ? 'Customer updated.' : `${v.name} registered.`)) return false;
      onSaved?.(id); onClose(); return true;
    }} />
  </Modal>;
}

export function ExpenseModal({ onClose }: { onClose: () => void }) {
  const { run } = useStore();
  return <Modal title="Record expense" onClose={onClose}>
    <Form submit="Save expense" initial={{ date: dayKey(), method: 'M-Pesa' }} fields={[
      { name: 'category', label: 'Category', type: 'select', options: EXPENSE_CATEGORIES }, { name: 'amount', label: 'Amount (KES)', type: 'number', required: true, min: 1 },
      { name: 'date', label: 'Date', type: 'date', required: true }, { name: 'method', label: 'Paid by', type: 'select', options: METHODS },
      { name: 'description', label: 'Description', type: 'textarea', required: true },
    ]} onSubmit={v => {
      if (!run(s => A.addExpense(s, { date: v.date, category: v.category as ExpenseCategory, amount: Number(v.amount), description: v.description, method: v.method as Method }), 'Expense recorded.')) return false;
      onClose(); return true;
    }} />
  </Modal>;
}

export function PaymentModal({ customer, owed, onClose }: { customer: Customer; owed: number; onClose: () => void }) {
  const { run, s } = useStore();
  return <Modal title={`Record payment from ${customer.name}`} onClose={onClose}>
    <p className="mb-3 text-slate-600">Oldest unpaid sales are settled first. This records money you have received; no payment is processed.</p>
    <Form submit="Record payment" initial={{ amount: String(owed), method: 'M-Pesa' }} fields={[
      { name: 'amount', label: 'Amount received (KES)', type: 'number', required: true, min: 1 },
      { name: 'method', label: 'Method', type: 'select', options: METHODS.filter(m => s.business.methods[m]) },
      { name: 'ref', label: 'Reference (optional)' },
    ]} onSubmit={v => {
      if (!run(st => A.recordPayment(st, customer.id, Number(v.amount), v.method as Method, v.ref), 'Payment recorded.')) return false;
      onClose(); return true;
    }} />
  </Modal>;
}
