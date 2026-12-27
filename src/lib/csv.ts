export function toCsv(head: string[], rows: (string | number)[][]) {
  // prefix formula-like text so spreadsheets do not execute it
  const cell = (v: string | number) => { let x = String(v); if (typeof v === 'string' && /^[=+\-@\t\r]/.test(x)) x = "'" + x; return /[",\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x; };
  return [head, ...rows].map(r => r.map(cell).join(',')).join('\r\n');
}
/** Uses the hosting page's download feature when present, otherwise a normal browser download. */
export async function download(filename: string, data: string) {
  const host = (window as unknown as { claude?: { use(n: string): Promise<{ save(a: { filename: string; data: string }): Promise<unknown> } | null> } }).claude;
  if (host?.use) { const d = await host.use('downloads'); if (!d) throw new Error('Downloads are not available in this view. Use Copy instead.'); await d.save({ filename, data }); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'text/csv' })); a.download = filename; a.click(); URL.revokeObjectURL(a.href);
}
