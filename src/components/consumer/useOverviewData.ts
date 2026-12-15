import { useEffect, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { db } from '../../firebaseConfig';
import { portalDate } from '../../utils/portalFormat';
import { loadMeterPeriods, meterUnits, readingDay, readingPeriods, type ConsumerReading } from '../../services/consumerMeterReadings';

export type Load<T> = { status: 'loading' | 'ready' | 'error'; data: T | null };

export interface UsageMonth { period: string; consumption: number | null }
export interface Usage {
  months: UsageMonth[];
  latest: ConsumerReading | null;
  units: string;
}
export interface Ticket {
  id: string;
  reference: string;
  type: string;
  status: string;
  submitted: Date | null;
}

/** The last twelve billing months of meter readings, oldest first. */
function useUsage(accountNumber: string): Load<Usage> {
  const [state, setState] = useState<Load<Usage>>({ status: 'loading', data: null });
  useEffect(() => {
    if (!accountNumber) {
      setState({ status: 'ready', data: { months: [], latest: null, units: 'units' } });
      return;
    }
    let live = true;
    setState({ status: 'loading', data: null });
    const { periods } = readingPeriods(readingDay().slice(0, 7), 12);
    loadMeterPeriods(accountNumber, periods).then(results => {
      if (!live) return;
      const readings = results.map(result => (result.status === 'fulfilled' ? result.value : null));
      if (results.every(result => result.status === 'rejected')) throw new Error('Readings unavailable');
      const latest = readings.find(Boolean) ?? null;
      const months = periods.map((period, i) => ({ period, consumption: readings[i]?.consumption ?? null })).reverse();
      setState({ status: 'ready', data: { months, latest, units: meterUnits(latest?.meterType ?? '') } });
    }).catch(() => { if (live) setState({ status: 'error', data: null }); });
    return () => { live = false; };
  }, [accountNumber]);
  return state;
}

/** The customer's most recent queries, kept live. */
function useTickets(accountNumber: string): Load<Ticket[]> {
  const [state, setState] = useState<Load<Ticket[]>>({ status: 'loading', data: null });
  useEffect(() => {
    if (!db || !accountNumber) {
      setState({ status: 'ready', data: [] });
      return;
    }
    return onSnapshot(
      query(collection(db, 'queries'), where('accountNumber', '==', accountNumber), orderBy('submissionDate', 'desc'), limit(3)),
      snapshot => setState({
        status: 'ready',
        data: snapshot.docs.map(doc => {
          const data = doc.data();
          return {
            id: doc.id,
            reference: String(data.referenceId ?? '').trim(),
            type: typeof data.queryType === 'string' && data.queryType.trim() ? data.queryType.trim() : 'General query',
            status: typeof data.status === 'string' ? data.status : 'Open',
            submitted: portalDate(data.submissionDate),
          };
        }),
      }),
      () => setState({ status: 'error', data: null }),
    );
  }, [accountNumber]);
  return state;
}

export function useOverviewData(accountNumber: string) {
  return { usage: useUsage(accountNumber), tickets: useTickets(accountNumber) };
}
