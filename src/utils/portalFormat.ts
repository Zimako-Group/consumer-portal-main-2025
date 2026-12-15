import { format, parse } from 'date-fns';

// Imports may contain a compact calendar date, a spreadsheet serial, or a Firestore timestamp.
export function portalDate(raw: unknown): Date | null {
  if (!raw) return null;
  let date: Date;
  if (raw instanceof Date) {
    date = raw;
  } else if (typeof raw === 'object' && 'toDate' in raw && typeof raw.toDate === 'function') {
    date = raw.toDate();
  } else {
    const value = String(raw).trim();
    if (/^\d{8}$/.test(value)) date = parse(value, 'yyyyMMdd', new Date());
    else if (/^\d{5}(\.\d+)?$/.test(value)) date = new Date(1899, 11, 30 + Math.floor(Number(value)));
    else if (/^\d{10}$/.test(value)) date = new Date(Number(value) * 1000);
    else if (/^\d{13}$/.test(value)) date = new Date(Number(value));
    else if (/^\d{1,2}[/.-]\d{1,2}[/.-]\d{4}$/.test(value)) date = parse(value.replace(/[.-]/g, '/'), 'd/M/yyyy', new Date());
    else if (/^\d+$/.test(value)) return null;
    else date = new Date(value);
  }
  return date.getFullYear() > 1970 ? date : null;
}

export function paymentDate(raw: unknown) {
  const date = portalDate(raw);
  return date ? format(date, 'd MMM yyyy') : 'Unavailable';
}

export function currency(amount: number | null) {
  return amount == null || !Number.isFinite(amount) ? 'Unavailable'
    : 'R ' + amount.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
