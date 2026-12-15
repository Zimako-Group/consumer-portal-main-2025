import { useEffect, useRef, useState } from 'react';
import { ArrowDownToLine, ArrowLeft, ArrowRight, Camera, Gauge, Plus, Search, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../contexts/AuthContext';
import {
  combineReadings, legacyPeriod, loadLegacyMeter, loadMeterPeriods, meterUnits, meterValue, readingDate,
  readingDay, readingPeriods, type ConsumerReading,
} from '../services/consumerMeterReadings';
import MeterReadingDialog from './MeterReadingDialog';
import '../styles/meterReadingsPage.css';

const pageSize = 6;

function UsageChart({ readings, meter }: { readings: ConsumerReading[]; meter: ConsumerReading | null }) {
  const [selectedId, setSelectedId] = useState('');
  const series = readings.filter(item => item.meterNumber === meter?.meterNumber &&
    meterUnits(item.meterType) === meterUnits(meter?.meterType ?? '') && item.date && item.consumption !== null && item.consumption >= 0)
    .slice(0, 6).reverse();
  const active = series.find(item => item.id === selectedId) ?? series[series.length - 1];
  const range = Math.max(1, ...series.map(item => item.consumption ?? 0));
  const unit = meterUnits(meter?.meterType ?? '');
  const monthLabel = new Intl.DateTimeFormat('en-GB', { month: 'short', year: '2-digit', timeZone: 'Africa/Johannesburg' });

  return (
    <section className="meter-panel meter-usage" aria-labelledby="meter-usage-heading">
      <div className="meter-usage-header">
        <h2 id="meter-usage-heading">Consumption</h2>
        {active && <span>{unit} per reading interval</span>}
      </div>
      {active ? (
        <>
          <div className="meter-usage-selection" aria-live="polite">
            <strong>{meterValue(active.consumption, unit)}</strong><span>{readingDate(active.date)}</span>
          </div>
          <div className="meter-bars" aria-label="Recent consumption">
            {series.map(item => {
              const amount = item.consumption ?? 0;
              const label = monthLabel.format(new Date(item.date + 'T12:00:00+02:00'));
              return (
                <button key={item.id} type="button" aria-pressed={item.id === active.id}
                  aria-label={readingDate(item.date) + ', ' + meterValue(amount, unit)} onClick={() => setSelectedId(item.id)}>
                  <span className="meter-bar-area"><span style={{ height: Math.max(3, amount / range * 100) + '%' }} /></span>
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </>
      ) : <p className="meter-state">Consumption will appear when usage is recorded for this meter.</p>}
    </section>
  );
}

function PhotoDialog({ photo, onClose }: { photo: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);
  return (
    <dialog ref={dialog} className="meter-dialog meter-photo-dialog" aria-labelledby="meter-photo-heading" onCancel={event => {
      event.preventDefault();
      onClose();
    }}>
      <div className="meter-dialog-inner">
        <header className="meter-dialog-header">
          <h2 id="meter-photo-heading">Meter photo</h2>
          <button type="button" className="meter-icon-button" aria-label="Close photo" onClick={onClose}><X size={20} /></button>
        </header>
        <img src={photo} alt="Submitted meter reading" />
      </div>
    </dialog>
  );
}

function csvCell(value: string | number | null) {
  if (value === null) return '';
  if (typeof value === 'number') return String(value);
  return '"' + (/^[=+\-@\t\r]/.test(value) ? "'" + value : value).replace(/"/g, '""') + '"';
}

function MeterHistory({ readings, pending, failed, canLoadOlder, onRetry, onLoadOlder }: {
  readings: ConsumerReading[];
  pending: boolean;
  failed: boolean;
  canLoadOlder: boolean;
  onRetry: () => void;
  onLoadOlder: () => void;
}) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [photo, setPhoto] = useState('');
  const term = search.trim().toLowerCase();
  const filtered = readings.filter(item => [item.date, readingDate(item.date), item.meterNumber, item.meterType]
    .some(value => value.toLowerCase().includes(term)));
  const count = Math.max(1, Math.ceil(filtered.length / pageSize));
  const activePage = Math.min(page, count - 1);
  const items = filtered.slice(activePage * pageSize, (activePage + 1) * pageSize);

  function exportReadings() {
    const csv = [
      'Date,Meter Number,Meter Type,Previous Reading,Current Reading,Consumption,Unit',
      ...filtered.map(item => [item.date, item.meterNumber, item.meterType, item.previous, item.current,
        item.consumption, meterUnits(item.meterType)].map(csvCell).join(',')),
    ].join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'meter_readings_' + readingDay() + '.csv';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.success('Meter readings exported');
  }

  return (
    <section className="meter-panel meter-history" aria-labelledby="meter-history-heading">
      <div className="meter-history-header">
        <div><h2 id="meter-history-heading">Reading history</h2>
          <p role="status">{pending ? 'Loading readings…' : filtered.length + (filtered.length === 1 ? ' reading' : ' readings')}</p>
        </div>
        <div className="meter-history-tools">
          <label className="meter-search">
            <Search size={17} aria-hidden="true" /><span className="sr-only">Search readings</span>
            <input type="search" placeholder="Find a meter or date" value={search} onChange={event => {
              setSearch(event.target.value);
              setPage(0);
            }} />
          </label>
          <button type="button" className="meter-secondary" onClick={exportReadings} disabled={!filtered.length}>
            <ArrowDownToLine size={16} /> Export CSV
          </button>
        </div>
      </div>
      {items.length > 0 ? (
        <table className="meter-table" aria-label="Meter reading history">
          <thead><tr>
            <th scope="col">Meter and date</th><th scope="col">Previous</th><th scope="col">Reading</th>
            <th scope="col">Used</th><th scope="col"><span className="sr-only">Photo</span></th>
          </tr></thead>
          <tbody>{items.map(item => {
            const unit = meterUnits(item.meterType);
            return (
              <tr key={item.id}>
                <td><strong>{item.meterNumber || 'Meter unavailable'}</strong><small>{readingDate(item.date)}</small></td>
                <td>{meterValue(item.previous, unit)}</td>
                <td><strong>{meterValue(item.current, unit)}</strong><small className="meter-mobile-used">Used {meterValue(item.consumption, unit)}</small></td>
                <td>{meterValue(item.consumption, unit)}</td>
                <td>{item.photoUrl && <button type="button" className="meter-icon-button" aria-label={'View photo for ' + readingDate(item.date)}
                  onClick={() => setPhoto(item.photoUrl)}><Camera size={17} /></button>}</td>
              </tr>
            );
          })}</tbody>
        </table>
      ) : !pending && !failed && <p className="meter-state">{term ? 'No loaded readings match your search.' : 'No readings found for this account.'}</p>}
      {failed && <div className="meter-history-status" role="alert">
        Some readings couldn’t load. <button className="meter-secondary" type="button" onClick={onRetry}>Retry</button>
      </div>}
      {(count > 1 || canLoadOlder) && (
        <div className="meter-history-footer">
          {canLoadOlder && <button className="meter-secondary" type="button" onClick={onLoadOlder} disabled={pending || failed}>Load older readings</button>}
          {count > 1 && <div className="meter-pagination">
            <button className="meter-icon-button" type="button" aria-label="Previous page" disabled={!activePage}
              onClick={() => setPage(activePage - 1)}><ArrowLeft size={17} /></button>
            <span>Page {activePage + 1} of {count}</span>
            <button className="meter-icon-button" type="button" aria-label="Next page" disabled={activePage >= count - 1}
              onClick={() => setPage(activePage + 1)}><ArrowRight size={17} /></button>
          </div>}
        </div>
      )}
      {photo && <PhotoDialog photo={photo} onClose={() => setPhoto('')} />}
    </section>
  );
}

function MeterWorkspace({ userId, accountNumber, authLoading, startSubmission }: {
  userId?: string;
  accountNumber: string;
  authLoading: boolean;
  startSubmission: boolean;
}) {
  const period = readingDay().slice(0, 7);
  const [request, setRequest] = useState({ start: period, initial: true });
  const [complete, setComplete] = useState<typeof request>();
  const [showForm, setShowForm] = useState(startSubmission);
  const [readings, setReadings] = useState<ConsumerReading[]>([]);
  const [legacyMeter, setLegacyMeter] = useState<ConsumerReading | null>(null);
  const [failed, setFailed] = useState(false);
  const [next, setNext] = useState<string | null>(null);
  const meter = readings.find(item => item.meterNumber) ?? legacyMeter;
  const pending = authLoading || (!!userId && !!accountNumber && complete !== request);

  useEffect(() => {
    if (!userId || !accountNumber) return;
    let cancelled = false;
    async function load() {
      try {
        const records: ConsumerReading[] = [];
        let hasFailure = false;
        let window = readingPeriods(request.start);
        let includeLegacy = request.initial;
        while (true) {
          const periods = includeLegacy ? [...new Set([...window.periods, legacyPeriod])] : window.periods;
          const result = await loadMeterPeriods(accountNumber, periods);
          if (cancelled) return;
          records.push(...result.flatMap(item => item.status === 'fulfilled' && item.value ? [item.value] : []));
          hasFailure ||= result.some(item => item.status === 'rejected');
          // Find an actual recent baseline before falling back to the original archive record.
          if (!request.initial || !window.next || records.some(item => item.period !== legacyPeriod && item.meterNumber && item.current !== null)) break;
          window = readingPeriods(window.next);
          includeLegacy = false;
        }
        setReadings(previous => combineReadings(previous, records));
        setNext(window.next);
        if (request.initial && !records.some(item => item.meterNumber)) {
          try {
            const legacy = await loadLegacyMeter(accountNumber);
            if (!cancelled) {
              setLegacyMeter(legacy);
              if (legacy?.date && legacy.current !== null) setReadings(previous => combineReadings(previous, [legacy]));
            }
          } catch {
            hasFailure = true;
          }
        }
        if (!cancelled) setFailed(hasFailure);
      } catch {
        if (!cancelled) setFailed(true);
      } finally {
        if (!cancelled) setComplete(request);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [accountNumber, request, userId]);

  const unit = meterUnits(meter?.meterType ?? '');
  return (
    <div className="meter-page">
      <div className="meter-overview">
        <section className="meter-latest" aria-labelledby="meter-latest-heading">
          <div className="meter-device"><Gauge size={20} aria-hidden="true" />
            <span>{meter ? 'Meter ' + meter.meterNumber : 'Municipal meter'}</span>
          </div>
          <div className="meter-latest-content">
            <h2 id="meter-latest-heading">Latest reading</h2>
            {meter?.current != null ? (
              <>
                <div className="meter-readout"><strong>{meterValue(meter.current)}</strong><span>{unit}</span></div>
                {meter.date && <p>{readingDate(meter.date)}</p>}
              </>
            ) : <p className="meter-no-data">{pending ? 'Loading reading…' : 'Reading unavailable'}</p>}
          </div>
          <button type="button" className="meter-primary" disabled={!accountNumber || !userId}
            onClick={() => setShowForm(true)}><Plus size={18} /> Submit reading</button>
        </section>
        <UsageChart readings={readings} meter={meter} />
      </div>
      <MeterHistory readings={readings} pending={pending} failed={!pending && failed} canLoadOlder={!!next}
        onRetry={() => setRequest({ ...request })}
        onLoadOlder={() => { if (next) setRequest({ start: next, initial: false }); }} />
      {showForm && (
        <MeterReadingDialog accountNumber={accountNumber} reading={meter} currentMonth={readings.find(item => item.period === period)}
          loading={pending} onClose={() => setShowForm(false)} onSave={item => setReadings(previous => combineReadings(previous, [item]))} />
      )}
    </div>
  );
}

export default function MeterReadings({ startSubmission = false }: { startSubmission?: boolean }) {
  const { currentUser, userData, loading } = useAuth();
  const accountNumber = String(userData?.accountNumber ?? '').trim();
  return <MeterWorkspace key={currentUser?.uid + '/' + accountNumber} userId={currentUser?.uid}
    accountNumber={accountNumber} authLoading={loading} startSubmission={startSubmission} />;
}
