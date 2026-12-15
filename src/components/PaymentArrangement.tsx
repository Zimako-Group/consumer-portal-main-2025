import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, CalendarDays, ChevronDown, Loader2, Plus, RefreshCw } from 'lucide-react';
import { addDoc, collection, getDocs, orderBy, query, Timestamp, where } from 'firebase/firestore';
import toast from 'react-hot-toast';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../firebaseConfig';
import { logUserActivity } from '../utils/activity';
import { currency, portalDate } from '../utils/portalFormat';

interface Arrangement {
  id: string;
  totalAmount: number | null;
  installmentAmount: number | null;
  remainingAmount: number | null;
  nextPaymentDate: Date | null;
  status: string;
}

const timeZone = 'Africa/Johannesburg';
const dayKey = new Intl.DateTimeFormat('sv-SE', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone });
const dateLabel = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone });

function parseAmount(value: unknown) {
  const raw = typeof value === 'string' ? value.replace(/[,\s]/g, '') : value;
  if (typeof raw !== 'number' && (typeof raw !== 'string' || !raw)) return null;
  const amount = Number(raw);
  return Number.isFinite(amount) ? amount : null;
}

function endOfArrangement(start: Date, months: number) {
  const end = new Date(start);
  end.setUTCDate(1);
  end.setUTCMonth(end.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate();
  end.setUTCDate(Math.min(start.getUTCDate(), lastDay));
  return end;
}

function ArrangementCard({ plan }: { plan: Arrangement }) {
  const { id, totalAmount, installmentAmount, remainingAmount, nextPaymentDate, status } = plan;
  const paid = totalAmount !== null && totalAmount > 0 && remainingAmount !== null
    ? Math.max(0, Math.min(totalAmount, totalAmount - remainingAmount))
    : null;

  return (
    <article className="payment-plan-card">
      <div className="payment-plan-card-header">
        <div className="payment-plan-card-title">
          <span className="payment-tile"><CalendarDays size={19} aria-hidden="true" /></span>
          <div>
            <h3>Payment plan</h3>
            <p>Reference {id.slice(0, 8)}</p>
          </div>
        </div>
        <span className="payment-plan-status" data-status={status}>{status || 'Unknown'}</span>
      </div>
      <dl className="payment-plan-figures">
        <div><dt>Monthly instalment</dt><dd>{currency(installmentAmount)}</dd></div>
        <div><dt>Next payment</dt><dd>{nextPaymentDate ? dateLabel.format(nextPaymentDate) : 'Unavailable'}</dd></div>
        <div><dt>Remaining</dt><dd>{currency(remainingAmount)}</dd></div>
      </dl>
      {paid !== null && totalAmount !== null && (
        <div className="payment-plan-progress">
          <progress value={paid} max={totalAmount} aria-label="Amount paid toward arrangement" />
          <span>{currency(paid)} paid of {currency(totalAmount)}</span>
        </div>
      )}
    </article>
  );
}

export default function PaymentArrangement({ accountNumber, balance, initiallyOpen }: {
  accountNumber: string;
  balance: number | null;
  initiallyOpen: boolean;
}) {
  const { currentUser, loading: authLoading } = useAuth();
  const userId = currentUser?.uid;
  const [plans, setPlans] = useState<Arrangement[]>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [readAttempt, setReadAttempt] = useState(-1);
  const [showForm, setShowForm] = useState(initiallyOpen);
  const [monthlyAmount, setMonthlyAmount] = useState('');
  const [start, setStart] = useState(() => dayKey.format(new Date()));
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const formHeading = useRef<HTMLHeadingElement>(null);
  const toggleButton = useRef<HTMLButtonElement>(null);
  const shouldFocusForm = useRef(false);

  useEffect(() => {
    if (!userId || !accountNumber) return;
    let cancelled = false;
    setFailed(false);
    async function loadArrangements() {
      try {
        if (!db) throw new Error('Payment arrangements unavailable');
        const all = await getDocs(query(collection(db, 'paymentArrangements'),
          where('accountNumber', '==', accountNumber), orderBy('createdAt', 'desc')));
        if (cancelled) return;
        setPlans(all.docs.map(item => {
          const plan = item.data();
          return {
            id: item.id,
            totalAmount: parseAmount(plan.totalAmount),
            installmentAmount: parseAmount(plan.installmentAmount),
            remainingAmount: parseAmount(plan.remainingAmount),
            nextPaymentDate: portalDate(plan.nextPaymentDate),
            status: typeof plan.status === 'string' ? plan.status.toLowerCase().trim() : '',
          };
        }));
      } catch {
        if (!cancelled) setFailed(true);
      } finally {
        if (!cancelled) setReadAttempt(attempt);
      }
    }
    void loadArrangements();
    return () => { cancelled = true; };
  }, [userId, accountNumber, attempt]);

  useEffect(() => {
    if (showForm && shouldFocusForm.current) {
      formHeading.current?.focus();
      shouldFocusForm.current = false;
    }
  }, [showForm]);

  const today = dayKey.format(new Date());
  const totalCents = Math.round((balance ?? 0) * 100);
  const parsedMonthly = parseAmount(monthlyAmount);
  const monthlyCents = Math.round((parsedMonthly ?? 0) * 100);
  const validMonthly = parsedMonthly !== null && Number.isSafeInteger(monthlyCents) &&
    Math.abs(parsedMonthly * 100 - monthlyCents) < 0.000001 && monthlyCents >= 100 && monthlyCents <= totalCents;
  const months = validMonthly ? Math.ceil(totalCents / monthlyCents) : 0;
  const finalCents = months ? totalCents - (months - 1) * monthlyCents : 0;
  const loading = authLoading || (!!userId && !!accountNumber && readAttempt !== attempt);
  const canCreate = !!userId && !!accountNumber && Number.isSafeInteger(totalCents) && totalCents >= 100;
  const startDate = new Date(start + 'T12:00:00+02:00');
  const validStart = /^\d{4}-\d{2}-\d{2}$/.test(start) && Number.isFinite(startDate.getTime()) && start >= today;
  const endDate = validStart ? endOfArrangement(startDate, months) : null;
  const validPlan = canCreate && validMonthly && validStart && endDate !== null && Number.isFinite(endDate.getTime());

  async function createArrangement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validPlan || !db || !userId || !endDate || loading || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    const amount = totalCents / 100;
    const installment = monthlyCents / 100;
    const data = {
      accountNumber,
      totalAmount: amount,
      installmentAmount: installment,
      startDate: startDate.toISOString(),
      endDate: endDate.toISOString(),
      nextPaymentDate: startDate.toISOString(),
      status: 'active',
      remainingAmount: amount,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };
    try {
      const saved = await addDoc(collection(db, 'paymentArrangements'), data);
      setPlans(previous => [{
        id: saved.id,
        totalAmount: amount,
        installmentAmount: installment,
        remainingAmount: amount,
        nextPaymentDate: startDate,
        status: data.status,
      }, ...(previous ?? []).filter(plan => plan.id !== saved.id)]);
      setShowForm(false);
      setMonthlyAmount('');
      setStart(today);
      toast.success('Payment arrangement created');
      void logUserActivity(userId, 'payment_arrangement', 'Created payment arrangement', { amount })
        .catch(() => { /* The arrangement has already been saved. */ });
    } catch {
      toast.error('Couldn’t create the arrangement. Please try again.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <section id="payment-arrangements" className="payment-panel payment-arrangements" aria-labelledby="payment-plan-heading">
      <header className="payment-arrangements-header">
        <div>
          <h2 id="payment-plan-heading">Payment arrangements</h2>
          {plans && <p>{plans.length} {plans.length === 1 ? 'plan' : 'plans'}</p>}
        </div>
        <button ref={toggleButton} type="button" className="payment-new-plan" aria-expanded={showForm && canCreate}
          aria-controls={showForm && canCreate ? 'payment-plan-form' : undefined} disabled={!canCreate || saving} onClick={() => {
            shouldFocusForm.current = !showForm;
            setShowForm(!showForm);
          }}>
          {showForm && canCreate ? <ChevronDown size={17} aria-hidden="true" /> : <Plus size={17} aria-hidden="true" />}
          {showForm && canCreate ? 'Close form' : 'New arrangement'}
        </button>
      </header>

      {showForm && canCreate && (
        <form id="payment-plan-form" className="payment-plan-form" onSubmit={createArrangement}>
          <h3 tabIndex={-1} ref={formHeading}>Set up a payment plan</h3>
          <div className="payment-form-grid">
            <div className="payment-form-inputs">
              <label>Monthly instalment
                <span className="payment-money-input">
                  <span aria-hidden="true">R</span>
                  <input name="monthlyAmount" type="number" inputMode="decimal" min="1" max={(totalCents / 100).toFixed(2)}
                    step="0.01" placeholder="0.00" required value={monthlyAmount} disabled={saving}
                    onChange={event => setMonthlyAmount(event.target.value)} />
                </span>
              </label>
              <label>First payment date
                <input type="date" name="startDate" required min={today} value={start} disabled={saving}
                  onChange={event => setStart(event.target.value)} />
              </label>
              {monthlyAmount && !validMonthly && (
                <p className="payment-form-note">Enter an amount from R 1 up to the outstanding balance, with up to two decimal places.</p>
              )}
            </div>
            <dl className="payment-plan-estimate" aria-live="polite">
              <div><dt>Balance to arrange</dt><dd>{currency(totalCents / 100)}</dd></div>
              <div><dt>Estimated instalments</dt><dd>{months || '—'}</dd></div>
              {months > 0 && <div><dt>Final instalment</dt><dd>{currency(finalCents / 100)}</dd></div>}
            </dl>
          </div>
          <div className="payment-form-footer">
            <button type="button" className="payment-quiet" disabled={saving} onClick={() => {
              setShowForm(false);
              toggleButton.current?.focus();
            }}>Cancel</button>
            <button type="submit" className="payment-solid" disabled={!validPlan || saving || loading}>
              {saving ? 'Creating…' : 'Create arrangement'} <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="payment-plan-state" role="status"><Loader2 size={19} className="motion-safe:animate-spin" /> Loading arrangements…</div>
      ) : failed ? (
        <div className="payment-plan-state" role="alert">Arrangements couldn’t load.
          <button type="button" className="payment-quiet" onClick={() => setAttempt(attempt + 1)}><RefreshCw size={15} /> Retry</button>
        </div>
      ) : !plans?.length && (
        <div className="payment-plan-state"><CalendarDays size={18} aria-hidden="true" />
          {accountNumber ? 'No payment arrangements yet.' : 'No municipal account is linked.'}
        </div>
      )}
      {!!plans?.length && (
        <>
          <div className="payment-plan-list">{plans.map(plan => <ArrangementCard key={plan.id} plan={plan} />)}</div>
          {plans.some(plan => plan.status === 'active') && (
            <p className="payment-instalment-note">Online instalment payments are currently unavailable.</p>
          )}
        </>
      )}
    </section>
  );
}
