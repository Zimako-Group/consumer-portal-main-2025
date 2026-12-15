import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import {
  ArrowRight, Check, ChevronDown, ClipboardList, Copy, Flag, MessageCircle, MessageSquarePlus,
  Receipt, RefreshCw, Send, UserRound, Wrench,
} from 'lucide-react';
import { addDoc, collection, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import toast from 'react-hot-toast';
import { db } from '../firebaseConfig';
import { useAuth } from '../contexts/AuthContext';
import { logUserActivity } from '../utils/activity';
import { portalDate } from '../utils/portalFormat';
import type { Query } from '../types/query';
import '../styles/queryPage.css';

const categories = [
  { type: 'Billing Issue', label: 'Billing', department: 'Revenue', icon: Receipt },
  { type: 'Technical Support', label: 'Technical support', department: 'Technical', icon: Wrench },
  { type: 'Account Management', label: 'Account details', department: 'Customer Care', icon: UserRound },
  { type: 'Service Request', label: 'Service request', department: 'Technical', icon: ClipboardList },
  { type: 'Complaint', label: 'Complaint', department: 'Customer Care', icon: Flag },
  { type: 'General Inquiry', label: 'General enquiry', department: 'Customer Care', icon: MessageCircle },
] as const;

const historyFilters = [
  { value: 'all', label: 'All queries' },
  { value: 'open', label: 'Awaiting resolution' },
  { value: 'resolved', label: 'Resolved' },
] as const;

type Category = typeof categories[number]['type'];
type HistoryFilter = typeof historyFilters[number]['value'];
type Ticket = Pick<Query, 'id' | 'description' | 'queryType' | 'referenceId' | 'resolutionMessage'> & {
  status: string;
  submissionDate: Date | null;
};
type Request = { limit: number };

const pageSize = 5;
const minDescription = 20;
const receivedDate = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Johannesburg',
});
const receivedTime = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Africa/Johannesburg',
});

function queryStatus(status: string) {
  switch (status.trim().toLowerCase()) {
    case 'resolved': return { key: 'resolved', label: 'Resolved' } as const;
    case 'active': return { key: 'active', label: 'In progress' } as const;
    case 'open': return { key: 'open', label: 'Open' } as const;
    default: return { key: 'unknown', label: status.trim() || 'Status unavailable' } as const;
  }
}

function QueryTicket({ ticket }: { ticket: Ticket }) {
  const category = categories.find(option => option.type === ticket.queryType);
  const Icon = category?.icon ?? MessageCircle;
  const status = queryStatus(ticket.status);

  return (
    <details className="query-ticket">
      <summary>
        <span className="query-ticket-icon"><Icon size={18} aria-hidden="true" /></span>
        <span className="query-ticket-main">
          <span className="query-ticket-title">{category?.label || ticket.queryType || 'Account query'}</span>
          <span className="query-ticket-meta">
            {ticket.referenceId && <span>Ref. {ticket.referenceId}</span>}
            {ticket.submissionDate && <time dateTime={ticket.submissionDate.toISOString()}>{receivedDate.format(ticket.submissionDate)}</time>}
          </span>
        </span>
        <span className="query-status" data-status={status.key}>{status.label}</span>
        <ChevronDown className="query-ticket-arrow" size={16} aria-hidden="true" />
      </summary>
      <div className="query-ticket-body">
        <h3>Your message</h3>
        <p>{ticket.description || 'No message recorded.'}</p>
        {ticket.submissionDate && (
          <time className="query-submitted-time" dateTime={ticket.submissionDate.toISOString()}>
            Sent at {receivedTime.format(ticket.submissionDate)} SAST
          </time>
        )}
        {ticket.resolutionMessage && status.key === 'resolved' && (
          <div className="query-reply">
            <h3><Check size={16} aria-hidden="true" /> Resolution</h3>
            <p>{ticket.resolutionMessage}</p>
          </div>
        )}
      </div>
    </details>
  );
}

function QueryWorkspace({ accountNumber, customerName, contactNumber, billing, userId, authLoading }: {
  accountNumber: string;
  customerName: string;
  contactNumber: string;
  billing: boolean;
  userId?: string;
  authLoading: boolean;
}) {
  const formId = useId();
  const [category, setCategory] = useState<Category | ''>(billing ? 'Billing Issue' : '');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [receipt, setReceipt] = useState('');
  const savingRef = useRef(false);
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [request, setRequest] = useState<Request>({ limit: pageSize });
  const [history, setHistory] = useState<{ request: Request; tickets: Ticket[]; more: boolean; failed?: boolean }>();

  useEffect(() => {
    if (!accountNumber || !userId) return;
    const database = db;
    const fail = () => setHistory(previous => ({ request, tickets: previous?.tickets ?? [], more: previous?.more ?? false, failed: true }));
    if (!database) {
      fail();
      return;
    }

    const historyQuery = query(collection(database, 'queries'), where('accountNumber', '==', accountNumber),
      orderBy('submissionDate', 'desc'), limit(request.limit + 1));

    return onSnapshot(historyQuery, snapshot => {
      setHistory({
        request,
        more: snapshot.docs.length > request.limit,
        tickets: snapshot.docs.slice(0, request.limit).map(item => {
          const data = item.data();
          return {
            id: item.id,
            referenceId: String(data.referenceId ?? ''),
            queryType: typeof data.queryType === 'string' ? data.queryType : '',
            description: typeof data.description === 'string' ? data.description : '',
            submissionDate: portalDate(data.submissionDate),
            status: typeof data.status === 'string' ? data.status : '',
            resolutionMessage: typeof data.resolutionMessage === 'string' ? data.resolutionMessage : '',
          };
        }),
      });
    }, fail);
  }, [accountNumber, request, userId]);

  const linked = !!userId && !!accountNumber;
  const pending = authLoading || (linked && history?.request !== request);
  const failed = !pending && history?.failed;
  const tickets = history?.tickets ?? [];
  const visible = tickets.filter(ticket => {
    const key = queryStatus(ticket.status).key;
    return filter === 'all' || (filter === 'resolved' ? key === 'resolved' : key === 'open' || key === 'active');
  });
  const count = description.trim().length;
  const department = categories.find(option => option.type === category)?.department;

  async function submitQuery(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!userId || !accountNumber || savingRef.current) return;
    if (!category || count < minDescription) {
      setFormError('Choose a category and enter at least 20 characters.');
      return;
    }
    if (!db) {
      setFormError('Queries are unavailable right now. Try again shortly.');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setFormError('');
    const timestamp = new Date().toISOString();
    const referenceId = Math.random().toString(36).slice(2, 8).toUpperCase();
    try {
      await addDoc(collection(db, 'queries'), {
        accountNumber, customerName, contactNumber, referenceId,
        queryType: category, description: description.trim(), userId,
        status: 'Open', submissionDate: timestamp, lastUpdated: timestamp, resolutionMessage: '',
      });
      setReceipt(referenceId);
      setCategory('');
      setDescription('');
      setFilter('all');
      const activityMetadata = { queryType: category, queryId: referenceId, accountNumber };
      void logUserActivity(userId, 'QUERY_SUBMISSION', `Submitted a ${category} query (Ref: ${referenceId})`, activityMetadata)
        .catch(() => { /* The query has already been submitted. */ });
    } catch {
      setFormError('Your query couldn’t be sent. Your message is still here, so you can retry.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  async function copyReference() {
    try {
      await navigator.clipboard.writeText(receipt);
      toast.success('Reference copied');
    } catch {
      toast.error('Couldn’t copy the reference. You can select and copy it.');
    }
  }

  return (
    <div className="query-page" id="query-form">
      <section className="query-composer" aria-labelledby={formId + '-title'}>
        <header className="query-composer-header">
          <div>
            <h2 id={formId + '-title'}>New query</h2>
            {accountNumber && <p>Account {accountNumber}</p>}
            <a className="query-history-shortcut" href="#query-history">View query history <ArrowRight size={16} aria-hidden="true" /></a>
          </div>
          <span className="query-composer-icon"><MessageSquarePlus size={25} aria-hidden="true" /></span>
        </header>
        {receipt && (
          <div className="query-receipt" role="status">
            <Check size={19} aria-hidden="true" />
            <div><strong>Query submitted</strong><span>Ref. {receipt}</span></div>
            <button type="button" className="query-icon-button" onClick={copyReference} aria-label="Copy query reference"><Copy size={16} /></button>
          </div>
        )}
        {linked ? (
          <form onSubmit={submitQuery} className="query-composer-form">
            <fieldset className="query-categories" disabled={saving}>
              <legend>Category</legend>
              <div>
                {categories.map(({ type, label, icon: Icon }) => (
                  <label key={type}>
                    <input type="radio" name="query-category" value={type} checked={category === type}
                      className="sr-only" onChange={() => setCategory(type)} required />
                    <Icon size={18} aria-hidden="true" /><span>{label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            {department && <p className="query-routing">Goes to <strong>{department}</strong></p>}
            <label className="query-description" htmlFor={formId + '-message'}>Your message</label>
            <textarea id={formId + '-message'} value={description} onChange={event => setDescription(event.target.value)}
              placeholder="Tell us what happened and include any relevant dates or reference numbers."
              rows={5} required minLength={minDescription} disabled={saving} aria-describedby={formId + '-length'} />
            <div className="query-form-footer">
              <span id={formId + '-length'}>{count < minDescription ? count + ' / ' + minDescription + ' minimum' : count + ' characters'}</span>
              <button type="submit" className="query-send" disabled={saving || !category || count < minDescription}>
                {saving ? 'Sending…' : 'Send query'} <Send size={16} aria-hidden="true" />
              </button>
            </div>
            {formError && <p className="query-form-error" role="alert">{formError}</p>}
          </form>
        ) : <p className="query-history-state" role="status">
          {authLoading ? 'Loading your account…' : 'A linked municipal account is needed to send a query.'}
        </p>}
      </section>

      <section className="query-history" id="query-history" aria-labelledby={formId + '-history'}>
        <header className="query-history-header">
          <h2 id={formId + '-history'}>Query history</h2>
          <p role="status">{pending ? 'Loading queries…' : filter === 'all'
            ? tickets.length + (tickets.length === 1 ? ' query' : ' queries') + (history?.more ? ' loaded' : '')
            : visible.length + ' of ' + tickets.length + (history?.more ? ' loaded queries' : ' queries')}</p>
        </header>
        <div className="query-history-filters" role="group" aria-label="Filter query history">
          {historyFilters.map(option => <button type="button" key={option.value} aria-pressed={filter === option.value}
            onClick={() => setFilter(option.value)}>{option.label}</button>)}
        </div>
        <div className="query-ticket-list">{visible.map(ticket => <QueryTicket ticket={ticket} key={ticket.id} />)}</div>
        {!pending && !failed && visible.length === 0 && (
          <p className="query-history-state">{filter !== 'all' ? 'No loaded queries match this filter.' : 'No queries submitted yet.'}</p>
        )}
        {failed && (
          <div className="query-history-state" role="alert">
            Query history couldn’t load. <button type="button" className="query-more" onClick={() => setRequest({ ...request })}>
              <RefreshCw size={15} aria-hidden="true" /> Retry
            </button>
          </div>
        )}
        {history?.more && !failed && (
          <button type="button" className="query-more" disabled={pending}
            onClick={() => setRequest({ limit: request.limit + pageSize })}>Load older queries <ChevronDown size={16} aria-hidden="true" /></button>
        )}
      </section>
    </div>
  );
}

export default function QueryForm({ billing = false, accountNumber, customerName, contactNumber }: {
  billing?: boolean;
  accountNumber: string;
  customerName: string;
  contactNumber: string;
}) {
  const { currentUser, loading } = useAuth();
  return <QueryWorkspace key={currentUser?.uid + '/' + accountNumber} userId={currentUser?.uid} authLoading={loading}
    accountNumber={accountNumber} customerName={customerName} contactNumber={contactNumber} billing={billing} />;
}
