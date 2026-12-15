import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { format } from 'date-fns';
import { getGreeting, getSASTHour } from '../utils/timeUtils';
import { currency, paymentDate, portalDate } from '../utils/portalFormat';
import { db } from '../firebaseConfig';
import Sidebar, { DashboardHeader } from './Sidebar';
import ConsumerOverview, { type OverviewCustomer } from './consumer/ConsumerOverview';
import { resolvePage, type Navigate } from './consumerNavigation';
import Settings from './Settings';
import UserAccount from './UserAccount';
import MeterReadings from './MeterReadings';
import QueryForm from './QueryForm';
import Payment from './Payment';
import Statement from './Statement';
import ActivityPage from '../pages/ActivityPage';
import IndigentApplication from './IndigentApplication';
import DashboardHelp from './DashboardHelp';
import DashboardChangelog from './DashboardChangelog';
import SessionManager from '../utils/sessionManager';
import { trackUserActivity } from '../utils/activityTracker';
import type { CommunicationPreferences } from '../types';
import '../styles/consumerDashboard.css';
import '../styles/consumerOverview.css';

interface DashboardProps {
  onLogout: () => void;
  userEmail: string;
  userName: string;
  accountNumber: string;
}

type Customer = OverviewCustomer;

function amount(value: unknown) {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  const raw = String(value).trim();
  return raw && Number.isFinite(Number(raw)) ? Number(raw) : null;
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
          paidDate: portalDate(data.lastPaymentDate),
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
        return <ConsumerOverview customer={customer} accountNumber={account} preferences={preferences} navigate={navigate}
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
