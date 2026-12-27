/** Fictional demonstration data for "AquaFresh Refill Centre". Dates are generated relative to today. Not industry figures. */
import type { State, Sale, Payment, Line, Expense, ExpenseCategory, Method, Category, Delivery, DeliveryStatus } from '../types';
import { addDays, dayKey } from '../lib/format';

export function seed(): State {
  let r = 7;
  const rand = () => (r = (r * 48271) % 2147483647) / 2147483647;
  const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];
  const at = (daysAgo: number, h: number, m = 0) => { const d = addDays(-daysAgo); d.setHours(h, m, 0, 0); return (d > new Date() ? new Date(Date.now() - (20 - h) * 60000) : d).toISOString(); };
  const day = (offset: number) => dayKey(addDays(offset));

  const products: State['products'] = [
    { id: 'r10', name: '10 L refill', price: 50, kind: 'refill', litres: 10, active: true },
    { id: 'r189', name: '18.9 L refill', price: 100, kind: 'refill', litres: 18.9, stockId: 'filled189', emptyId: 'empty189', active: true },
    { id: 'r20', name: '20 L refill', price: 110, kind: 'refill', litres: 20, stockId: 'filled20', emptyId: 'empty20', active: true },
    { id: 'b05', name: '500 ml bottled water', price: 30, kind: 'bottled', litres: 0.5, stockId: 'b05', active: true },
    { id: 'b1', name: '1 L bottled water', price: 50, kind: 'bottled', litres: 1, stockId: 'b1', active: true },
    { id: 'bulk', name: 'Bulk water (per 100 L)', price: 400, kind: 'bulk', litres: 100, active: true },
  ];
  const stock: State['stock'] = [
    { id: 'water', name: 'Purified water', group: 'Water', unit: 'L', qty: 2350, min: 1000, unitCost: 1.2 },
    { id: 'raw', name: 'Raw water', group: 'Water', unit: 'L', qty: 6200, min: 2500, unitCost: 0.5 },
    { id: 'filled189', name: 'Filled 18.9 L containers', group: 'Containers', unit: 'pcs', qty: 34, min: 15, unitCost: 450 },
    { id: 'filled20', name: 'Filled 20 L containers', group: 'Containers', unit: 'pcs', qty: 22, min: 10, unitCost: 480 },
    { id: 'empty189', name: 'Empty 18.9 L bottles', group: 'Containers', unit: 'pcs', qty: 58, min: 25, unitCost: 420 },
    { id: 'empty20', name: 'Empty 20 L bottles', group: 'Containers', unit: 'pcs', qty: 9, min: 15, unitCost: 450 },
    { id: 'b05', name: '500 ml bottled water', group: 'Bottled', unit: 'pcs', qty: 184, min: 100, unitCost: 16 },
    { id: 'b1', name: '1 L bottled water', group: 'Bottled', unit: 'pcs', qty: 42, min: 60, unitCost: 28 },
    { id: 'caps', name: 'Caps and seals', group: 'Packaging', unit: 'pcs', qty: 640, min: 200, unitCost: 4 },
    { id: 'labels', name: 'Branded labels', group: 'Packaging', unit: 'pcs', qty: 150, min: 200, unitCost: 3 },
  ];
  const staff: State['staff'] = [
    { id: 's1', name: 'Grace Wanjiku', phone: '0712 000 101', role: 'owner', active: true },
    { id: 's2', name: 'Brian Otieno', phone: '0722 000 102', role: 'manager', active: true },
    { id: 's3', name: 'Faith Muthoni', phone: '0733 000 103', role: 'attendant', active: true },
    { id: 's4', name: 'Kevin Mutua', phone: '0745 000 104', role: 'attendant', active: true },
    { id: 's5', name: 'Hassan Abdi', phone: '0110 000 105', role: 'attendant', active: false },
  ];
  const cust = (id: string, name: string, phone: string, location: string, category: Category, delivery = '', notes = '') => ({ id, name, phone, location, category, delivery, notes, createdAt: day(-150) });
  const customers = [
    cust('c1', 'Mary Njeri', '0700 111 001', 'Kilimani, Argwings Kodhek Rd', 'Household', 'Gate B, call on arrival', 'Prefers 18.9 L'),
    cust('c2', 'Savanna Tech Hub (demo)', '0700 111 002', 'Westlands, Waiyaki Way', 'Office', '3rd floor, Mon and Thu mornings', 'Invoice monthly'),
    cust('c3', 'Mama Njoroge Eatery (demo)', '0700 111 003', 'Kawangware', 'Wholesale', 'Back entrance before 8am'),
    cust('c4', 'Peter Kamau', '0700 111 004', 'South B', 'Regular delivery', 'Hse 14, Saturdays'),
    cust('c5', 'Amina Yusuf', '0700 111 005', 'Lavington', 'Regular delivery', 'Leave with caretaker'),
    cust('c6', 'Sunrise Kindergarten (demo)', '0700 111 006', 'Ngong Road', 'Office', 'Deliver before 10am'),
    cust('c7', 'David Ochieng', '0700 111 007', 'Kileleshwa', 'Household'),
    cust('c8', 'Corner Kiosk Umoja (demo)', '0700 111 008', 'Umoja Innercore', 'Wholesale', '', 'Pays on Fridays'),
    cust('c9', 'Lucy Akinyi', '0700 111 009', 'Hurlingham', 'Walk-in'),
  ];
  const staffAt = () => pick(['s2', 's3', 's3', 's4', 's4']);
  const methodAt = (): Method => { const x = rand(); return x < 0.62 ? 'M-Pesa' : x < 0.92 ? 'Cash' : x < 0.97 ? 'Bank' : 'Other'; };
  const line = (pid: string, qty: number): Line => { const p = products.find(x => x.id === pid)!; return { productId: pid, name: p.name, qty, price: p.price, litres: p.litres }; };

  const sales: Sale[] = [], payments: Payment[] = [];
  let seq = 1001;
  for (let d = 160; d >= 0; d--) {
    const n = d === 0 ? 12 : 6 + Math.floor(rand() * 7) + Math.floor((160 - d) / 50);
    for (let i = 0; i < n; i++) {
      const c = rand() < 0.45 ? pick(customers) : null;
      const trade = c && (c.category === 'Wholesale' || c.category === 'Office');
      const pid = trade ? pick(['r189', 'r20', 'bulk', 'r189']) : pick(['r10', 'r189', 'r189', 'r20', 'r20', 'b05', 'b1']);
      const qty = pid === 'bulk' ? 2 + Math.floor(rand() * 5) : pid.startsWith('b') ? 1 + Math.floor(rand() * 8) : 1 + Math.floor(rand() * (trade ? 10 : 3));
      const lines = [line(pid, qty)];
      if (rand() < 0.18) lines.push(line('b05', 1 + Math.floor(rand() * 4)));
      const gross = lines.reduce((s, l) => s + l.qty * l.price, 0);
      const discount = trade && gross > 800 && rand() < 0.3 ? 50 : 0;
      const total = gross - discount;
      const date = at(d, 7 + Math.floor((i / n) * 12), Math.floor(rand() * 59));
      const id = 'sa' + seq, staffId = staffAt();
      sales.push({ id, no: 'AF-' + seq, date, customerId: c?.id ?? null, lines, discount, fee: 0, total, staffId });
      seq++;
      const x = rand();
      // recent trade sales are sometimes still unpaid
      const paid = c && d < 24 && x < (trade ? 0.3 : 0.08) ? (rand() < 0.4 ? Math.round(total / 20) * 10 : 0) : total;
      if (paid) { const method = methodAt(); payments.push({ id: 'p' + id, date, saleId: id, customerId: c?.id ?? null, amount: paid, method, ref: method === 'M-Pesa' ? 'DEMO' + (100000 + seq) : '', staffId }); }
    }
  }
  sales.reverse(); payments.reverse();

  const expenses: Expense[] = [];
  const exp = (d: number, category: ExpenseCategory, amount: number, description: string, method: Method = 'M-Pesa') => expenses.push({ id: 'e' + expenses.length, date: day(-d), category, amount, description, method, staffId: 's1' });
  for (let d = 160; d >= 0; d--) {
    const date = addDays(-d);
    if (date.getDate() === 1) { exp(d, 'Rent', 15000, 'Shop rent', 'Bank'); exp(d, 'Electricity', 4200 + Math.floor(rand() * 900), 'Power tokens'); }
    if (date.getDate() === 28) exp(d, 'Staff salaries', 36000, 'Monthly staff salaries', 'Bank');
    if (date.getDay() === 1) exp(d, 'Water supply', 2200 + Math.floor(rand() * 8) * 100, 'Raw water bowser');
    if (date.getDay() === 3) exp(d, 'Packaging', 900 + Math.floor(rand() * 5) * 100, 'Caps, seals and labels');
    if (date.getDay() === 5) exp(d, 'Transportation', 800 + Math.floor(rand() * 6) * 100, 'Fuel for delivery motorbike', 'Cash');
    if (d % 45 === 12) exp(d, 'Water testing', 3500, 'Sample test fee (demo)');
  }
  exp(0, 'Transportation', 450, 'Fuel top-up', 'Cash');
  exp(0, 'Miscellaneous', 200, 'Cleaning supplies', 'Cash');
  exp(12, 'Equipment maintenance', 2800, 'Sediment filter replacement');
  expenses.reverse();

  const del = (id: string, cid: string, lines: Line[], fee: number, status: DeliveryStatus, staffId: string, offset: number): Delivery => {
    const c = customers.find(x => x.id === cid)!;
    return { id, customerId: cid, name: c.name, phone: c.phone, location: c.location, lines, fee, status, staffId, date: day(offset), notes: c.delivery };
  };
  const deliveries = [
    del('d1', 'c2', [line('r189', 8)], 200, 'Out for delivery', 's4', 0),
    del('d2', 'c4', [line('r20', 2)], 100, 'Assigned', 's4', 0),
    del('d3', 'c1', [line('r189', 3)], 100, 'Pending', '', 0),
    del('d4', 'c6', [line('r20', 6), line('b05', 24)], 250, 'Pending', '', 1),
    del('d5', 'c5', [line('r189', 2)], 150, 'Cancelled', 's3', -1),
  ];
  // one completed delivery, linked to a paid sale from yesterday
  const done = sales.find(x => dayKey(x.date) === day(-1))!;
  const dc = customers[6];
  done.customerId = dc.id; done.deliveryId = 'd6';
  payments.filter(p => p.saleId === done.id).forEach(p => (p.customerId = dc.id));
  deliveries.push({ id: 'd6', customerId: dc.id, name: dc.name, phone: dc.phone, location: dc.location, lines: done.lines, fee: 0, staffId: 's3', date: day(-1), status: 'Delivered', saleId: done.id, notes: '' });

  const mv = (i: number, d: number, itemId: string, qty: number, type: State['movements'][number]['type'], note: string) => ({ id: 'm' + i, date: at(d, 8), itemId, qty, type, note, staffId: 's2' });
  const production = Array.from({ length: 20 }, (_, i) => {
    const raw = 1800 + Math.floor(rand() * 7) * 100;
    return { id: 'pr' + i, date: day(-i), raw, output: Math.round(raw * (0.68 + rand() * 0.08)), activities: i % 7 === 3 ? ['Sediment filtration', 'Carbon filtration', 'Reverse osmosis', 'UV treatment', 'Filter backwash'] : ['Sediment filtration', 'Carbon filtration', 'Reverse osmosis', 'UV treatment'], notes: '', staffId: 's2' };
  });

  return {
    version: 1, seq,
    business: { name: 'AquaFresh Refill Centre', phone: '0700 000 000', email: 'hello@aquafresh.example', location: 'Naivasha Road, Kawangware, Nairobi', model: 'hybrid', openingCash: 45000, methods: { Cash: true, 'M-Pesa': true, Bank: true, Other: true } },
    prefs: { chartPeriod: 'daily', showAlerts: true, compact: false },
    currentStaffId: 's1',
    products, stock, staff, customers, sales, payments, expenses, deliveries, production,
    movements: [
      mv(1, 0, 'water', production[0].output, 'Production', 'Morning production run'),
      mv(2, 0, 'raw', -production[0].raw, 'Production', 'Morning production run'),
      mv(3, 1, 'empty20', -2, 'Damaged / lost', 'Cracked during washing'),
      mv(4, 2, 'raw', 5000, 'Received', 'From Maji Bowser Supplies (demo)'),
      mv(5, 3, 'water', 1000, 'Received', 'Treated water from Clearflow Ltd (demo)'),
      mv(6, 4, 'caps', 500, 'Received', 'From PackRight (demo)'),
      mv(7, 5, 'b05', 240, 'Received', 'From bottling supplier (demo)'),
    ],
    activities: [
      { id: 'a1', date: at(0, 8, 5), staffId: 's2', text: 'Logged the morning production run' },
      { id: 'a2', date: at(1, 17, 20), staffId: 's3', text: 'Delivered order to David Ochieng' },
      { id: 'a3', date: at(1, 11, 0), staffId: 's2', text: 'Recorded 2 damaged 20 L bottles' },
    ],
    equipment: [
      { id: 'q1', name: 'Sediment and carbon filter set', type: 'Filtration system', last: day(-12), next: day(18), status: 'Operational', notes: 'Backwash weekly.' },
      { id: 'q2', name: 'Booster pump 1', type: 'Water pump', last: day(-95), next: day(-5), status: 'Needs attention', notes: 'Unusual noise on start-up.' },
      { id: 'q3', name: 'RO membrane unit (500 LPH)', type: 'Reverse osmosis', last: day(-80), next: day(10), status: 'Operational', notes: 'Watch TDS readings.' },
      { id: 'q4', name: 'Raw water tank 10,000 L', type: 'Storage tank', last: day(-60), next: day(30), status: 'Operational', notes: 'Clean and disinfect.' },
      { id: 'q5', name: 'UV steriliser', type: 'Other purification', last: day(-200), next: day(4), status: 'Operational', notes: 'Replace lamp at service.' },
    ],
    maintenance: [
      { id: 'mn1', equipmentId: 'q1', date: day(-12), cost: 2800, notes: 'Replaced sediment cartridge' },
      { id: 'mn2', equipmentId: 'q3', date: day(-80), cost: 6500, notes: 'Membrane flush and O-rings' },
    ],
    tests: [
      { id: 't1', date: day(-12), point: 'Dispensing tap', ph: 7.1, tds: 48, result: 'Pass', notes: 'Demo lab slip' },
      { id: 't2', date: day(-57), point: 'Storage tank outlet', ph: 7.3, tds: 55, result: 'Pass', notes: '' },
      { id: 't3', date: day(-1), point: 'RO outlet', ph: 7.0, tds: 61, result: 'Awaiting result', notes: 'Sample sent' },
    ],
  };
}
