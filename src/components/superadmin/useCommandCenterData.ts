import { useCallback, useEffect, useState } from 'react';
import {
  collection, getCountFromServer, getDocs, limit, onSnapshot, orderBy, query, where,
} from 'firebase/firestore';
import { format, startOfDay, subDays, subMonths } from 'date-fns';
import { db } from '../../firebaseConfig';
import { getCurrentMonthStats as getCommsStats } from '../../utils/communicationStats';
import { getBiweeklyUniqueUsers } from '../../utils/activityTracker';
import { portalDate } from '../../utils/portalFormat';

export type Status = 'loading' | 'ready' | 'error';
export interface Slice<T> { status: Status; data: T | null }

export interface Band { label: string; count: number; value: number }
export interface Debtor { account: string; name: string; balance: number }
export interface Portfolio {
  accounts: number;
  active: number;
  bookValue: number;
  owing: number;
  inCredit: number;
  paying: number;
  payments: number;
  bands: Band[];
  topDebtors: Debtor[];
}
export interface Meters { consumption: number; meters: number; period: Date }
export interface PulsePoint { day: string; label: string; count: number }
export interface Pipeline { open: number; active: number; resolved: number }
export interface Comms { sms: number; email: number; whatsapp: number }
export interface FeedItem { id: string; action: string; component: string; who: string; date: Date | null }

export interface CommandCenterData {
  portfolio: Slice<Portfolio>;
  meters: Slice<Meters>;
  pulse: Slice<PulsePoint[]>;
  pipeline: Slice<Pipeline>;
  comms: Slice<Comms>;
  portalUsers: Slice<number>;
  feed: Slice<FeedItem[]>;
  refreshedAt: Date | null;
  refresh: () => void;
}

function store() {
  if (!db) throw new Error('Firestore is not configured');
  return db;
}

const loading = { status: 'loading', data: null } as const;
const failed = { status: 'error', data: null } as const;
const ready = <T,>(data: T): Slice<T> => ({ status: 'ready', data });

/** Imported balances arrive as numbers, "R 1,234.50" strings or "N/A". */
export function amount(raw: unknown): number | null {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  if (typeof raw !== 'string') return null;
  const cleaned = raw.replace(/[^0-9.-]/g, '');
  if (!cleaned || cleaned === '-' || cleaned === '.') return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

const bandEdges: [string, number][] = [
  ['< 1k', 1_000],
  ['1–5k', 5_000],
  ['5–20k', 20_000],
  ['20–50k', 50_000],
  ['50k+', Infinity],
];

async function loadPortfolio(): Promise<Portfolio> {
  const snapshot = await getDocs(collection(store(), 'customers'));
  const bands: Band[] = bandEdges.map(([label]) => ({ label, count: 0, value: 0 }));
  const debtors: Debtor[] = [];
  let active = 0, bookValue = 0, owing = 0, inCredit = 0, paying = 0, payments = 0;

  snapshot.forEach(doc => {
    const data = doc.data();
    if (String(data.accountStatus ?? '').trim().toLowerCase() === 'active') active++;

    const paid = amount(data.lastPaymentAmount);
    if (paid) {
      paying++;
      payments += Math.abs(paid);
    }

    const balance = amount(data.outstandingTotalBalance);
    if (balance == null) return;
    bookValue += balance;
    if (balance < 0) inCredit++;
    if (balance <= 0) return;
    owing++;
    const band = bands[bandEdges.findIndex(([, upper]) => balance < upper)];
    band.count++;
    band.value += balance;
    debtors.push({
      account: String(data.accountNumber || doc.id),
      name: String(data.accountHolderName || data.customerName || 'Unnamed account').trim(),
      balance,
    });
  });

  debtors.sort((a, b) => b.balance - a.balance);
  return {
    accounts: snapshot.size, active, bookValue, owing, inCredit, paying, payments, bands,
    topDebtors: debtors.slice(0, 6),
  };
}

/** Readings live under meterReadings/{yyyy}/{MM}; show the latest month that has any. */
async function loadMeters(): Promise<Meters> {
  for (let back = 0; back < 6; back++) {
    const period = subMonths(new Date(), back);
    const snapshot = await getDocs(collection(store(), 'meterReadings', format(period, 'yyyy'), format(period, 'MM')));
    if (snapshot.empty) continue;
    let consumption = 0, meters = 0;
    snapshot.forEach(doc => {
      const value = amount(doc.data().Consumption);
      if (value != null) {
        consumption += value;
        meters++;
      }
    });
    return { consumption, meters, period };
  }
  throw new Error('No meter readings in the last six months');
}

async function loadPulse(days = 30): Promise<PulsePoint[]> {
  const start = startOfDay(subDays(new Date(), days - 1));
  const snapshot = await getDocs(query(
    collection(store(), 'userActivities'),
    where('timestamp', '>=', start),
    orderBy('timestamp', 'desc'),
  ));
  const counts: Record<string, number> = {};
  snapshot.forEach(doc => {
    const date = portalDate(doc.data().timestamp);
    if (date) {
      const key = format(date, 'yyyy-MM-dd');
      counts[key] = (counts[key] || 0) + 1;
    }
  });
  return Array.from({ length: days }, (_, i) => {
    const date = subDays(new Date(), days - 1 - i);
    const day = format(date, 'yyyy-MM-dd');
    return { day, label: format(date, 'd MMM'), count: counts[day] || 0 };
  });
}

async function loadPipeline(): Promise<Pipeline> {
  const count = async (status: string) =>
    (await getCountFromServer(query(collection(store(), 'queries'), where('status', '==', status)))).data().count;
  const [open, active, resolved] = await Promise.all([count('Open'), count('Active'), count('Resolved')]);
  return { open, active, resolved };
}

async function loadComms(): Promise<Comms> {
  const stats = await getCommsStats();
  if (!stats) throw new Error('Communication stats unavailable');
  return { sms: stats.sms || 0, email: stats.email || 0, whatsapp: stats.whatsapp || 0 };
}

function who(data: Record<string, unknown>) {
  const meta = (data.metadata || {}) as Record<string, unknown>;
  const candidate = [meta.userName, meta.name, meta.email, meta.userEmail, data.userEmail, meta.accountNumber]
    .find(value => typeof value === 'string' && value.trim());
  return candidate ? String(candidate).trim() : 'Portal user';
}

export function useCommandCenterData(): CommandCenterData {
  const [portfolio, setPortfolio] = useState<Slice<Portfolio>>(loading);
  const [meters, setMeters] = useState<Slice<Meters>>(loading);
  const [pulse, setPulse] = useState<Slice<PulsePoint[]>>(loading);
  const [pipeline, setPipeline] = useState<Slice<Pipeline>>(loading);
  const [comms, setComms] = useState<Slice<Comms>>(loading);
  const [portalUsers, setPortalUsers] = useState<Slice<number>>(loading);
  const [feed, setFeed] = useState<Slice<FeedItem[]>>(loading);
  const [refreshedAt, setRefreshedAt] = useState<Date | null>(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (!db) {
      [setPortfolio, setMeters, setPulse, setPipeline, setComms, setPortalUsers].forEach(set => set(failed));
      return;
    }
    let live = true;
    const settle = <T,>(promise: Promise<T>, set: (slice: Slice<T>) => void) =>
      promise.then(
        data => { if (live) set(ready(data)); },
        error => { console.error('Command center:', error); if (live) set(failed); },
      );
    Promise.allSettled([
      settle(loadPortfolio(), setPortfolio),
      settle(loadMeters(), setMeters),
      settle(loadPulse(), setPulse),
      settle(loadPipeline(), setPipeline),
      settle(loadComms(), setComms),
      settle(getBiweeklyUniqueUsers(), setPortalUsers),
    ]).then(() => { if (live) setRefreshedAt(new Date()); });
    return () => { live = false; };
  }, [round]);

  useEffect(() => {
    if (!db) {
      setFeed(failed);
      return;
    }
    return onSnapshot(
      query(collection(store(), 'userActivities'), orderBy('timestamp', 'desc'), limit(14)),
      snapshot => setFeed(ready(snapshot.docs.map(doc => {
        const data = doc.data();
        return {
          id: doc.id,
          action: String(data.action || data.type || 'activity'),
          component: String(data.component || ''),
          who: who(data),
          date: portalDate(data.timestamp),
        };
      }))),
      error => {
        console.error('Command center feed:', error);
        setFeed(failed);
      },
    );
  }, []);

  const refresh = useCallback(() => {
    setPortfolio(loading); setMeters(loading); setPulse(loading);
    setPipeline(loading); setComms(loading); setPortalUsers(loading);
    setRound(value => value + 1);
  }, []);

  return { portfolio, meters, pulse, pipeline, comms, portalUsers, feed, refreshedAt, refresh };
}
