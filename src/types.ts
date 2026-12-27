export type Role = 'owner' | 'manager' | 'attendant';
export type Model = 'own' | 'supplier' | 'hybrid';
export type Method = 'Cash' | 'M-Pesa' | 'Bank' | 'Other';
export type Category = 'Walk-in' | 'Household' | 'Office' | 'Wholesale' | 'Regular delivery';
export type DeliveryStatus = 'Pending' | 'Assigned' | 'Out for delivery' | 'Delivered' | 'Cancelled';
export type ExpenseCategory = 'Rent' | 'Electricity' | 'Staff salaries' | 'Water supply' | 'Packaging' | 'Transportation' | 'Equipment maintenance' | 'Water testing' | 'Miscellaneous';
export type MovementType = 'Received' | 'Production' | 'Sale' | 'Filled' | 'Returned' | 'Adjustment' | 'Damaged / lost';

export interface Product { id: string; name: string; price: number; kind: 'refill' | 'bottled' | 'bulk'; litres: number; stockId?: string; emptyId?: string; active: boolean }
export interface StockItem { id: string; name: string; group: 'Water' | 'Containers' | 'Bottled' | 'Packaging'; unit: string; qty: number; min: number; unitCost: number }
export interface Movement { id: string; date: string; itemId: string; qty: number; type: MovementType; note: string; staffId: string }
/** `filled` = handed over a pre-filled container from stock (customer's empty comes back). */
export interface Line { productId: string; name: string; qty: number; price: number; litres: number; filled?: boolean }
export interface Sale { id: string; no: string; date: string; customerId: string | null; lines: Line[]; discount: number; fee: number; total: number; staffId: string; deliveryId?: string }
/** Money actually received. Credit is whatever a sale's total has not yet been paid. */
export interface Payment { id: string; date: string; saleId: string; customerId: string | null; amount: number; method: Method; ref: string; staffId: string }
export interface Customer { id: string; name: string; phone: string; location: string; category: Category; delivery: string; notes: string; createdAt: string }
export interface Expense { id: string; date: string; category: ExpenseCategory; amount: number; description: string; method: Method; staffId: string }
export interface Delivery { id: string; customerId: string | null; name: string; phone: string; location: string; lines: Line[]; fee: number; staffId: string; date: string; status: DeliveryStatus; saleId?: string; notes: string }
export interface Staff { id: string; name: string; phone: string; role: Role; active: boolean }
export interface Activity { id: string; date: string; staffId: string; text: string }
export interface Production { id: string; date: string; raw: number; output: number; activities: string[]; notes: string; staffId: string }
export interface Equipment { id: string; name: string; type: string; last: string; next: string; status: 'Operational' | 'Needs attention' | 'Out of service'; notes: string }
export interface Maintenance { id: string; equipmentId: string; date: string; cost: number; notes: string }
export interface WaterTest { id: string; date: string; point: string; ph: number; tds: number; result: 'Pass' | 'Fail' | 'Awaiting result'; notes: string }
export interface Business { name: string; phone: string; email: string; location: string; model: Model; openingCash: number; methods: Record<Method, boolean> }
export interface Prefs { chartPeriod: 'daily' | 'weekly' | 'monthly'; showAlerts: boolean; compact: boolean }

/** A change the server must apply (Supabase mode). Ignored in demo mode. */
export interface Op { fn: string; args: Record<string, unknown> }

export interface State {
  pending?: Op[];
  version: number; business: Business; prefs: Prefs; currentStaffId: string; seq: number;
  products: Product[]; stock: StockItem[]; movements: Movement[]; sales: Sale[]; payments: Payment[];
  customers: Customer[]; expenses: Expense[]; deliveries: Delivery[]; staff: Staff[]; activities: Activity[];
  production: Production[]; equipment: Equipment[]; maintenance: Maintenance[]; tests: WaterTest[];
}
