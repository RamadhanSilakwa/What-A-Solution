export const kes = (n: number) => (n < 0 ? '-' : '') + 'KES ' + Math.abs(Math.round(n)).toLocaleString('en-KE');
export const num = (n: number) => (Math.round(n * 10) / 10).toLocaleString('en-KE');
/** Local calendar day, YYYY-MM-DD (never toISOString, which shifts the day in Nairobi). */
export const dayKey = (d: Date | string = new Date()) => {
  if (typeof d === 'string' && d.length === 10) return d;
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};
export const addDays = (n: number, from = new Date()) => { const d = new Date(from); d.setDate(d.getDate() + n); return d; };
export const parseDay = (k: string) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const fmtDate = (d: string) => (d.length === 10 ? parseDay(d) : new Date(d)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
export const fmtDateTime = (d: string) => new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const validPhone = (p: string) => /^(\+254|254|0)[17]\d{8}$/.test(p.replace(/[\s-]/g, ''));
