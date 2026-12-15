import { useEffect, useRef, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, CalendarDays, ChevronDown, Download, FileText, Loader2, Receipt, RefreshCw, Wallet } from 'lucide-react';
import { collection, getDocs, orderBy, query, where } from 'firebase/firestore';
import toast from 'react-hot-toast';
import { db } from '../firebaseConfig';
import { useAuth } from '../contexts/AuthContext';
import { logUserActivity } from '../utils/activity';
import { currency, portalDate } from '../utils/portalFormat';
import BrandLogo from './BrandLogo';
import '../styles/statementPage.css';

type TransactionType = 'debit' | 'credit';
type TransactionFilter = 'all' | TransactionType;

interface Transaction {
  id: string;
  date: Date | null;
  day: string;
  description: string;
  amount: number | null;
  type: TransactionType | null;
}

interface AccountSummary {
  openingBalance: number | null;
  outstandingBalance: number | null;
  lastPayment: number | null;
  lastPaymentDate: Date | null;
}

const timeZone = 'Africa/Johannesburg';
const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone });
const dateKey = new Intl.DateTimeFormat('sv-SE', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone });
const monthFormat = new Intl.DateTimeFormat('en-GB', { month: 'long', timeZone });
const statementPeriods = ['2025-03', '2025-02', '2025-01', '2024-12', '2024-11', '2024-10'].map(value => {
  const [year, month] = value.split('-');
  const name = monthFormat.format(new Date(Date.UTC(Number(year), Number(month) - 1, 1)));
  return { value, month, year, label: name + ' ' + year };
});

const transactionFilters: { value: TransactionFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'debit', label: 'Debits' },
  { value: 'credit', label: 'Credits' },
];

function readAmount(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const normalized = value.replace(/[,\s]/g, '');
  if (!normalized) return null;
  const number = Number(normalized);
  return Number.isFinite(number) ? number : null;
}

function transactionAmount({ amount, type }: Transaction) {
  return currency(amount === null || type === null ? amount : Math.abs(amount));
}

function sumTransactions(transactions: Transaction[], type: TransactionType) {
  let total = 0;
  for (const transaction of transactions) {
    if (transaction.type !== type) continue;
    if (transaction.amount === null) return null;
    total += Math.abs(transaction.amount);
  }
  return total;
}

function TransactionTable({ transactions }: { transactions: Transaction[] }) {
  return (
    <table className="statement-table" aria-label="Transaction history">
      <thead>
        <tr><th scope="col">Transaction</th><th scope="col">Date</th><th scope="col">Amount</th></tr>
      </thead>
      <tbody>
        {transactions.map(transaction => {
          const { id, type, date, day, description } = transaction;
          const Icon = type === 'credit' ? ArrowDownLeft : type === 'debit' ? ArrowUpRight : Receipt;
          const dateLabel = date ? dateFormat.format(date) : 'Date unavailable';
          return (
            <tr key={id} data-type={type || undefined}>
              <td>
                <div className="statement-entry">
                  <span className="statement-entry-icon"><Icon size={17} aria-hidden="true" /></span>
                  <div>
                    <span className="statement-entry-title">{description}</span>
                    {type && <span className="statement-entry-kind">{type === 'credit' ? 'Credit' : 'Debit'}</span>}
                    <span className="statement-entry-mobile-date">{dateLabel}</span>
                  </div>
                </div>
              </td>
              <td>{date ? <time dateTime={day}>{dateLabel}</time> : dateLabel}</td>
              <td className="statement-entry-amount">{transactionAmount(transaction)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function StatementWorkspace({ accountNumber, userId, authLoading }: {
  accountNumber: string;
  userId?: string;
  authLoading: boolean;
}) {
  const [period, setPeriod] = useState(statementPeriods[0]);
  const [account, setAccount] = useState<AccountSummary>();
  const [transactions, setTransactions] = useState<Transaction[]>();
  const [loadError, setLoadError] = useState<'account' | 'history'>();
  const [attempt, setAttempt] = useState(0);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [filter, setFilter] = useState<TransactionFilter>('all');
  const [downloading, setDownloading] = useState(false);
  const downloadInProgress = useRef(false);

  useEffect(() => {
    if (!userId || !accountNumber) return;
    let cancelled = false;
    async function loadStatements() {
      setLoadError(undefined);
      try {
        if (!db) throw new Error('Statement data is unavailable');
        const customerQuery = query(collection(db, 'customers'), where('accountNumber', '==', accountNumber));
        const customers = await getDocs(customerQuery);
        if (cancelled) return;
        if (customers.empty) throw new Error('Account record unavailable');
        const data = customers.docs[0].data();
        setAccount({
          openingBalance: readAmount(data.openingBalance),
          outstandingBalance: readAmount(data.outstandingTotalBalance),
          lastPayment: readAmount(data.lastPaymentAmount),
          lastPaymentDate: portalDate(data.lastPaymentDate),
        });
        try {
          const history = query(collection(db, 'transactions'), where('accountNumber', '==', accountNumber), orderBy('date', 'desc'));
          const results = await getDocs(history);
          if (cancelled) return;
          const entries = results.docs.map(item => {
            const row = item.data();
            const date = portalDate(row.date);
            const type = typeof row.type === 'string' ? row.type.trim().toLowerCase() : '';
            return {
              id: item.id,
              date,
              day: date ? dateKey.format(date) : '',
              description: typeof row.description === 'string' && row.description.trim() ? row.description : 'Account transaction',
              type: type === 'debit' || type === 'credit' ? type : null,
              amount: readAmount(row.amount),
            } satisfies Transaction;
          });
          setTransactions(entries.sort((a, b) => (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0)));
        } catch {
          if (!cancelled) setLoadError('history');
        }
      } catch {
        if (!cancelled) setLoadError('account');
      }
    }
    void loadStatements();
    return () => { cancelled = true; };
  }, [accountNumber, userId, attempt]);

  async function downloadStatement() {
    if (!userId || !account || downloadInProgress.current) return;
    downloadInProgress.current = true;
    setDownloading(true);
    try {
      const { StatementGenerator } = await import('./StatementGenerator');
      await new StatementGenerator({}).generateStatement({ accountNumber, month: period.month, year: period.year });
      toast.success(period.label + ' statement downloaded');
      void logUserActivity(userId, 'STATEMENT_DOWNLOAD', 'Downloaded statement for ' + period.label, {
        statementMonth: period.label,
      }).catch(() => { /* The file has already been downloaded. */ });
    } catch {
      toast.error('Couldn’t download this statement. Please try again.');
    } finally {
      downloadInProgress.current = false;
      setDownloading(false);
    }
  }

  const accountLoading = authLoading || (!!userId && !!accountNumber && !account && !loadError);
  const historyLoading = accountLoading || (!!account && !transactions && !loadError);
  const filtered = filter !== 'all' || !!from || !!to;
  const shown = (transactions ?? []).filter(entry =>
    (filter === 'all' || entry.type === filter) &&
    (!from && !to || entry.day && (!from || entry.day >= from) && (!to || entry.day <= to))
  );
  const summary = [
    { label: 'Outstanding balance', amount: account?.outstandingBalance },
    { label: 'Opening balance', amount: account?.openingBalance },
    { label: 'Last payment', amount: account?.lastPayment, date: account?.lastPaymentDate },
  ];

  return (
    <div className="statements-page">
      <div className="statement-overview">
        <section className="statement-cover" aria-labelledby="statement-period-heading">
          <div className="statement-cover-content">
            <p className="statement-cover-label">Statement period</p>
            <h2 id="statement-period-heading">{period.label}</h2>
            <p className="statement-cover-account">{accountNumber ? 'Account ' + accountNumber : 'No account linked'}</p>
            <div className="statement-download-controls">
              <div className="statement-period-picker">
                <CalendarDays size={17} aria-hidden="true" />
                <select aria-label="Statement month" value={period.value} disabled={downloading} onChange={event => {
                  const selected = statementPeriods.find(month => month.value === event.target.value);
                  if (selected) setPeriod(selected);
                }}>
                  {statementPeriods.map(month => <option key={month.value} value={month.value}>{month.label}</option>)}
                </select>
                <ChevronDown size={15} aria-hidden="true" />
              </div>
              <button type="button" className="statement-download" disabled={!account || downloading} onClick={downloadStatement}>
                {downloading ? <Loader2 className="motion-safe:animate-spin" size={17} /> : <Download size={17} />}
                {downloading ? 'Preparing PDF…' : 'Download PDF'}
              </button>
            </div>
            {loadError === 'account' && (
              <div className="statement-cover-error" role="alert">
                Account details couldn’t load. <button type="button" onClick={() => setAttempt(attempt + 1)}>Retry</button>
              </div>
            )}
          </div>
          <div className="statement-document-art" aria-hidden="true">
            <span className="statement-document-back" />
            <div className="statement-document">
              <BrandLogo className="h-12" />
              <span className="statement-document-rule" />
              <span className="statement-document-rule short" />
              <span className="statement-document-grid" />
              <span className="statement-document-icon"><FileText size={25} /></span>
            </div>
          </div>
        </section>

        <section className="statement-card statement-account" aria-labelledby="statement-account-heading">
          <div className="statement-account-heading">
            <h2 id="statement-account-heading">Account balance</h2>
            <span><Wallet size={17} aria-hidden="true" /></span>
          </div>
          <dl aria-busy={accountLoading}>
            {summary.map(({ label, amount, date }, index) => (
              <div key={label} className={index === 0 ? 'statement-outstanding' : 'statement-account-row'}>
                <dt>{label}{date && <time dateTime={dateKey.format(date)}>{dateFormat.format(date)}</time>}</dt>
                <dd>{accountLoading ? '…' : currency(amount ?? null)}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <section className="statement-card statement-history" aria-labelledby="statement-history-heading">
        <div className="statement-history-header">
          <div>
            <h2 id="statement-history-heading">Transaction history</h2>
            <p role="status">
              {historyLoading ? 'Loading transactions…' : transactions ? shown.length + (shown.length === 1 ? ' transaction' : ' transactions') : 'Account transactions'}
            </p>
          </div>
          <div className="statement-kinds" role="group" aria-label="Transaction type">
            {transactionFilters.map(({ value, label }) => (
              <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>
            ))}
          </div>
        </div>
        <div className="statement-history-filter">
          <label>
            <span>From</span>
            <input type="date" value={from} max={to || undefined} onChange={event => setFrom(event.target.value)} />
          </label>
          <label>
            <span>To</span>
            <input type="date" value={to} min={from || undefined} onChange={event => setTo(event.target.value)} />
          </label>
          {filtered && <button type="button" className="statement-text-button" onClick={() => {
            setFrom('');
            setTo('');
            setFilter('all');
          }}>Clear filters</button>}
        </div>
        {historyLoading ? (
          <div className="statement-history-state" aria-hidden="true"><Loader2 className="motion-safe:animate-spin" size={24} /></div>
        ) : loadError ? (
          <div className="statement-history-state" role="alert">
            <p>{loadError === 'history' ? 'Transaction history couldn’t load.' : 'Couldn’t load transactions for this account.'}</p>
            <button type="button" className="statement-text-button" onClick={() => setAttempt(attempt + 1)}>
              <RefreshCw size={15} /> Retry
            </button>
          </div>
        ) : shown.length ? (
          <>
            <TransactionTable transactions={shown} />
            <dl className="statement-totals" aria-label="Totals for shown transactions">
              {filter !== 'credit' && <div><dt>Debits shown</dt><dd>{currency(sumTransactions(shown, 'debit'))}</dd></div>}
              {filter !== 'debit' && <div><dt>Credits shown</dt><dd>{currency(sumTransactions(shown, 'credit'))}</dd></div>}
            </dl>
          </>
        ) : (
          <div className="statement-history-state">
            <Receipt size={27} aria-hidden="true" />
            <p>{filtered ? 'No transactions match these filters.' : 'No transactions are recorded for this account yet.'}</p>
          </div>
        )}
      </section>
    </div>
  );
}

export default function Statement() {
  const { currentUser, userData, loading } = useAuth();
  const accountNumber = String(userData?.accountNumber ?? '').trim();
  return <StatementWorkspace key={currentUser?.uid + '/' + accountNumber} accountNumber={accountNumber}
    userId={currentUser?.uid} authLoading={loading} />;
}
