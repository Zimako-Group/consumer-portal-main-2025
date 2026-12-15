import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { format, lastDayOfMonth } from 'date-fns';
import { CalendarDays, ChevronRight, Copy, CreditCard, Eye, EyeOff, FileText, RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';
import { getGreeting, getSASTHour } from '../utils/timeUtils';
import { currency, paymentDate } from '../utils/portalFormat';
import { db } from '../firebaseConfig';
import Sidebar, { DashboardHeader, QuickActions } from './Sidebar';
import { resolvePage, type Navigate } from './consumerNavigation';
import Settings from './Settings';
import UserAccount from './UserAccount';
import MeterReadings from './MeterReadings';
import QueryForm from './QueryForm';
import Payment from './Payment';
import Statement from './Statement';
import UserActivity from './UserActivity';
import ActivityPage from '../pages/ActivityPage';
import IndigentApplication from './IndigentApplication';
import DashboardHelp from './DashboardHelp';
import DashboardChangelog from './DashboardChangelog';
import SessionManager from '../utils/sessionManager';
import { trackUserActivity } from '../utils/activityTracker';
import type { CommunicationPreferences } from '../types';
import '../styles/consumerDashboard.css';

interface DashboardProps {
  onLogout: () => void;
  userEmail: string;
  userName: string;
  accountNumber: string;
}

interface Customer {
  holder: string;
  contactNumber: string;
  accountStatus: string;
  accountType: string;
  balance: number | null;
  payment: number | null;
  paidOn: string;
}

function amount(value: unknown) {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  const raw = String(value).trim();
  return raw && Number.isFinite(Number(raw)) ? Number(raw) : null;
}

function Overview({ customer, accountNumber, navigate, retry, updatedAt, now }: {
  customer: Customer | null;
  accountNumber: string;
  navigate: Navigate;
  retry: () => void;
  updatedAt: Date | null;
  now: Date;
}) {
  const [hidden, setHidden] = useState(() => sessionStorage.getItem('hideAmounts') === 'true');
  const money = (value: number | null) => hidden ? '••••••' : currency(value);
  const status = customer?.accountStatus;
  const copyAccount = async () => {
    try {
      await navigator.clipboard.writeText(accountNumber);
      toast.success('Account number copied');
    } catch {
      toast.error('Could not copy. Select the account number to copy it manually.');
    }
  };
  return (
    <div className="portal-overview">
      <section className="portal-balance" aria-label="Account balance">
        <div className="flex items-center gap-2">
          <h2>Current balance</h2>
          {customer && (
            <button aria-label={hidden ? 'Show amounts' : 'Hide amounts'}
              className="portal-privacy" onClick={() => {
                sessionStorage.setItem('hideAmounts', String(!hidden));
                setHidden(!hidden);
              }}>
              {hidden ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          )}
        </div>
        {customer ? (
          <>
            <div className="portal-amount">{money(customer.balance)}</div>
            <p><CalendarDays size={16} /> Due {format(lastDayOfMonth(now), 'd MMMM yyyy')}</p>
            <div className="portal-balance-buttons">
              <button onClick={() => navigate('payment')}><CreditCard size={17} />Pay now</button>
              <button onClick={() => navigate('statements')}><FileText size={17} />View statement</button>
            </div>
          </>
        ) : (
          <>
            <div className="portal-unavailable">Balance unavailable</div>
            <p>{accountNumber ? 'We couldn’t load your account details.' : 'No municipal account is linked.'}</p>
            <div className="portal-balance-buttons">
              {accountNumber && <button onClick={retry}><RefreshCw size={16} />Retry</button>}
              <button onClick={() => navigate('help')}>Get help</button>
            </div>
          </>
        )}
      </section>
      <QuickActions navigate={navigate} />
      <div className="portal-lower">
        <section className="portal-panel portal-box">
          <div className="portal-heading-row">
            <h2 className="portal-heading">Recent activity</h2>
            <button className="portal-link" onClick={() => navigate('activities')}>View all <ChevronRight size={15} /></button>
          </div>
          <UserActivity
            externalActivities={updatedAt ? [{ id: 'preferences', type: 'preferences', date: updatedAt }] : undefined} />
        </section>
        <section className="portal-panel portal-box">
          <div className="portal-heading-row">
            <h2 className="portal-heading">Account summary</h2>
            <button className="portal-link" aria-label="View account details" onClick={() => navigate('account')}><ChevronRight size={19} /></button>
          </div>
          <dl className="portal-summary">
            <div><dt>Account number</dt>
              <dd>{accountNumber || 'Not linked'}
                {accountNumber && <button aria-label="Copy account number" onClick={copyAccount}><Copy size={15} /></button>}
              </dd>
            </div>
            <div><dt>Account status</dt><dd>{status ? (
              <span className={status.toLowerCase() === 'active' ? 'portal-active' : 'capitalize'}>{status.toLowerCase()}</span>
            ) : 'Unavailable'}</dd></div>
            <div><dt>Last payment</dt><dd>{customer ? money(customer.payment) : 'Unavailable'}</dd></div>
            <div><dt>Payment date</dt><dd>{customer?.paidOn || 'Unavailable'}</dd></div>
          </dl>
        </section>
      </div>
    </div>
  );
}

const emptyPreferences: CommunicationPreferences = {
  sms: { enabled: false, value: '' },
  whatsapp: { enabled: false, value: '' },
  email: { enabled: false, value: '' },
};

export default function Dashboard({ onLogout, userEmail, userName, accountNumber }: DashboardProps) {
  const [params, setParams] = useSearchParams();
  const current = resolvePage(params.get('tab'));
  const action = params.get('action');
  const [now, setNow] = useState(() => new Date());
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [preferences, setPreferences] = useState(emptyPreferences);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [showIndigentModal, setShowIndigentModal] = useState(false);
  const session = useRef<SessionManager | null>(null);
  const account = accountNumber.trim();
  const name = userName.trim() || userEmail.split('@')[0];
  const greeting = getGreeting(getSASTHour()).toLowerCase().replace(/^g/, 'G');

  const navigate: Navigate = destination => {
    if (destination === 'indigent') {
      setShowIndigentModal(true);
    } else if (destination === 'arrangement') {
      setParams({ tab: 'payments', action: 'arrangement' });
    } else if (destination === 'submit') {
      setParams({ tab: 'readings', action: 'submit' });
    } else {
      setParams(destination === 'dashboard' ? {} : { tab: destination });
    }
  };

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [current, action]);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadAccount() {
      setLoading(true);
      setCustomer(null);
      setPreferences(emptyPreferences);
      setUpdatedAt(null);
      try {
        if (!db || !account) return;
        const record = await getDoc(doc(db, 'customers', account));
        if (cancelled || !record.exists()) return;
        const data = record.data();
        setCustomer({
          holder: data.accountHolderName || userName,
          contactNumber: String(data.contactNumber ?? '').trim(),
          accountStatus: String(data.accountStatus || '').trim(),
          accountType: data.accountType || 'Standard',
          balance: amount(data.outstandingTotalBalance),
          payment: amount(data.lastPaymentAmount),
          paidOn: paymentDate(data.lastPaymentDate),
        });
        setPreferences({
          ...emptyPreferences,
          email: { enabled: true, value: userEmail },
          ...data.communicationPreferences,
        });
      } catch {
        if (!cancelled) setCustomer(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadAccount();
    return () => { cancelled = true; };
  }, [account, userEmail, userName, attempt]);

  const logout = useCallback(async () => {
    session.current?.stopMonitoring();
    await onLogout();
  }, [onLogout]);

  useEffect(() => {
    const manager = new SessionManager(async () => {
      if (account) {
        await trackUserActivity(account, 'session', 'Dashboard', {
          action: 'timeout', reason: 'inactivity', duration: '5 minutes',
        });
      }
      window.alert('Your session has expired due to inactivity. You will be logged out.');
      await logout();
    }, 5 * 60 * 1000);
    session.current = manager;
    manager.startMonitoring();
    return () => manager.stopMonitoring();
  }, [logout, account]);

  async function savePreferences(next: CommunicationPreferences) {
    if (!db || !account) throw new Error('Account unavailable');
    await updateDoc(doc(db, 'customers', account), { communicationPreferences: next });
    setPreferences(next);
    setUpdatedAt(new Date());
  }

  function content() {
    switch (current) {
      case 'dashboard':
        return <Overview customer={customer} accountNumber={account} navigate={navigate}
          retry={() => setAttempt(attempt + 1)} updatedAt={updatedAt} now={now} />;
      case 'account':
        return <UserAccount userName={name} userEmail={userEmail} accountNumber={account}
          accountHolder={customer?.holder || ''} accountType={customer?.accountType || 'Unavailable'}
          accountStatus={customer?.accountStatus} lastPaymentDate={customer?.paidOn}
          lastAmountPaid={currency(customer?.payment ?? null)} preferences={preferences}
          onSave={savePreferences} navigate={navigate} />;
      case 'settings':
        return <Settings preferences={preferences} onSave={savePreferences} />;
      case 'statements':
        return <Statement />;
      case 'readings':
        return <MeterReadings startSubmission={action === 'submit'} />;
      case 'query':
        return <QueryForm billing={action === 'billing'} accountNumber={account}
          customerName={customer?.holder || name} contactNumber={customer?.contactNumber || ''} />;
      case 'payment':
        return <Payment accountNumber={account} holder={customer?.holder || ''} balance={customer?.balance ?? null}
          lastPayment={customer?.payment ?? null} paidOn={customer?.paidOn || 'Unavailable'} openPlan={action === 'arrangement'} />;
      case 'activities':
        return <ActivityPage externalActivities={updatedAt
          ? [{ id: 'preferences', type: 'preferences', date: updatedAt }]
          : undefined} />;
      case 'help':
        return <DashboardHelp onNavigateToChangelog={() => navigate('changelog')} />;
      case 'changelog':
        return <DashboardChangelog onBackToHelp={() => navigate('help')} />;
    }
  }

  return (
    <div className="consumer-portal" data-view={current}>
      <Sidebar current={current} navigate={navigate} onLogout={logout} />
      <main className="portal-main">
        <div className="portal-content">
          <DashboardHeader current={current} name={name} date={format(now, 'EEEE, d MMMM yyyy')}
            greeting={name ? `${greeting}, ${name.split(/\s+/)[0]}` : greeting} navigate={navigate} />
          {loading ? (
            <div role="status" aria-label="Loading account" className="space-y-6 motion-safe:animate-pulse">
              <div className="h-64 rounded-3xl bg-slate-400/20" />
              <div className="h-32 rounded-3xl bg-slate-400/10" />
            </div>
          ) : (
            <div key={current + action} className={current === 'dashboard' ? 'portal-home' : 'portal-page'}>{content()}</div>
          )}
        </div>
      </main>
      {showIndigentModal && <IndigentApplication onClose={() => setShowIndigentModal(false)} />}
    </div>
  );
}
