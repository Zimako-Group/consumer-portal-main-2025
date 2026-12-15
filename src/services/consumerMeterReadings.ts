import { collection, doc, getDoc, getDocs, query, runTransaction, where, type DocumentData } from 'firebase/firestore';
import { db } from '../firebaseConfig';
import { portalDate } from '../utils/portalFormat';

const timeZone = 'Africa/Johannesburg';
const dateKey = new Intl.DateTimeFormat('sv-SE', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone });
const dateLabel = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone });
export const meterNumberFormat = new Intl.NumberFormat('en-ZA', { maximumFractionDigits: 3 });
export const archiveStart = '2024-01';
export const legacyPeriod = '2024-09';

export interface ConsumerReading {
  id: string;
  documentId: string;
  period: string;
  date: string;
  previousDate: string;
  meterNumber: string;
  meterType: string;
  tariffCode: string;
  current: number | null;
  previous: number | null;
  consumption: number | null;
  photoUrl: string;
  source: DocumentData;
}

export function readingDay(date: Date = new Date()) {
  return dateKey.format(date);
}

export function readingDate(day: string) {
  return day ? dateLabel.format(new Date(day + 'T12:00:00+02:00')) : 'Date unavailable';
}

export function meterUnits(type: string) {
  if (/\b(water|watermeter)\b/i.test(type)) return 'm³';
  if (/electr|power|energy/i.test(type)) return 'kWh';
  return 'units';
}

export function meterValue(value: number | null | undefined, units?: string) {
  return value == null ? '—' : meterNumberFormat.format(value) + (units ? ' ' + units : '');
}

function parseReadingDay(value: unknown) {
  const text = String(value ?? '').trim();
  const dateOnly = text.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3');
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateOnly)) {
    const date = new Date(dateOnly + 'T12:00:00+02:00');
    return Number.isFinite(date.getTime()) && readingDay(date) === dateOnly ? dateOnly : '';
  }
  const date = portalDate(value);
  return date ? readingDay(date) : '';
}

function parseValue(value: unknown) {
  const raw = typeof value === 'string' ? value.replace(/[,\s]/g, '') : value;
  if (typeof raw !== 'number' && (typeof raw !== 'string' || !raw)) return null;
  const number = Number(raw);
  return Number.isFinite(number) ? number : null;
}

function readRecord(documentId: string, period: string, data: DocumentData): ConsumerReading {
  return {
    id: period + '/' + documentId,
    documentId,
    period,
    date: parseReadingDay(data.CurrReadDate),
    previousDate: parseReadingDay(data.PrevReadDate),
    meterNumber: String(data.MeterNumber ?? '').trim(),
    meterType: String(data.MeterType ?? '').trim(),
    tariffCode: String(data.TariffCode ?? '').trim(),
    current: parseValue(data.CurrRead),
    previous: parseValue(data.PrevRead),
    consumption: parseValue(data.Consumption),
    photoUrl: typeof data.photoUrl === 'string' ? data.photoUrl : '',
    source: data,
  };
}

export function readingPeriods(start: string, count = 12) {
  const [year, month] = start.split('-').map(Number);
  const periods = Array.from({ length: count }, (_, index) =>
    new Date(Date.UTC(year, month - 1 - index, 1)).toISOString().slice(0, 7)
  ).filter(period => period >= archiveStart);
  const next = new Date(Date.UTC(year, month - 1 - count, 1)).toISOString().slice(0, 7);
  return { periods, next: next >= archiveStart ? next : null };
}

export function combineReadings(...groups: ConsumerReading[][]) {
  const records = new Map(groups.flat().map(item => [item.id, item]));
  return [...records.values()].sort((a, b) => (b.date || b.period).localeCompare(a.date || a.period));
}

export async function loadMeterPeriods(accountNumber: string, periods: string[]) {
  const database = db;
  if (!database) throw new Error('Meter records are unavailable');
  return Promise.allSettled(periods.map(async period => {
    const [year, month] = period.split('-');
    const reference = (id: string) => doc(database, 'meterReadings', year, month, id);
    let snapshot = await getDoc(reference(accountNumber));
    const canonicalId = accountNumber.toLowerCase();
    if (!snapshot.exists() && canonicalId !== accountNumber) snapshot = await getDoc(reference(canonicalId));
    return snapshot.exists() ? readRecord(snapshot.id, period, snapshot.data()) : null;
  }));
}

export async function loadLegacyMeter(accountNumber: string) {
  if (!db) throw new Error('Meter records are unavailable');
  const matches = await getDocs(query(collection(db, 'meterReadings'), where('AccountNo', '==', accountNumber)));
  return combineReadings(matches.docs.map(item => readRecord(item.id, '', item.data()))).find(item => item.meterNumber) ?? null;
}

export async function saveConsumerReading(options: {
  accountNumber: string;
  day: string;
  value: number;
  lastReading: ConsumerReading;
  currentMonth: ConsumerReading | undefined;
  photoUrl?: string;
  location?: { latitude: number; longitude: number } | null;
}) {
  if (!db) throw new Error('Meter records are unavailable');
  const database = db;
  const { accountNumber, day, value, lastReading, currentMonth, photoUrl, location } = options;
  if (!Number.isFinite(value) || value < 0 || day !== readingDay()) {
    throw new Error('Enter a valid reading for today.');
  }
  const [year, month] = day.split('-');
  const period = year + '-' + month;
  const existing = currentMonth?.period === period ? currentMonth : undefined;
  const yearRef = doc(database, 'meterReadings', year);
  const accountRef = doc(database, 'meterReadings', year, month, existing?.documentId ?? accountNumber.toLowerCase());

  return runTransaction(database, async transaction => {
    const saved = await transaction.get(accountRef);
    const latest = saved.exists() ? readRecord(saved.id, period, saved.data()) : null;
    if (latest && latest.meterNumber && latest.meterNumber !== lastReading.meterNumber) {
      throw new Error('This period is linked to another meter. Reload your readings before submitting.');
    }
    if (latest && (!existing || latest.current !== existing.current || latest.date !== existing.date)) {
      throw new Error('A newer reading is available. Reload your readings and try again.');
    }
    const previous = latest ? latest.previous : lastReading.current;
    if (lastReading.current !== null && value <= lastReading.current) {
      throw new Error('Enter a reading higher than the last recorded reading.');
    }

    const savedData = {
      AccountNo: accountNumber,
      AccountHolder: lastReading.source.AccountHolder ?? '',
      Address: lastReading.source.Address ?? '',
      Description: lastReading.source.Description ?? '',
      ErfNo: lastReading.source.ErfNo ?? '',
      Factor: lastReading.source.Factor ?? 1,
      Suburb: lastReading.source.Suburb ?? '',
      Town: lastReading.source.Town ?? '',
      MeterNumber: lastReading.meterNumber,
      MeterType: lastReading.meterType,
      TariffCode: lastReading.tariffCode,
      CurrRead: value,
      CurrReadDate: day.replace(/-/g, ''),
      PrevRead: previous,
      PrevReadDate: (latest ? latest.previousDate : lastReading.date).replace(/-/g, ''),
      Consumption: previous === null ? null : Number((value - previous).toFixed(3)),
      Period: year + month,
      ReadType: 'CUSTOMER',
      Status: 'ACTIVE',
      accountNoIndex: accountNumber.toLowerCase(),
      month,
      uploadDate: period,
      uploadTimestamp: new Date().toISOString(),
      year,
      photoUrl: photoUrl ?? null,
      location: location ?? null,
    };

    transaction.set(yearRef, {}, { merge: true });
    transaction.set(accountRef, savedData, { merge: true });
    return readRecord(accountRef.id, period, { ...latest?.source, ...savedData });
  });
}
