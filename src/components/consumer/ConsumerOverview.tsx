import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { differenceInCalendarDays, format, getDaysInMonth, lastDayOfMonth } from 'date-fns';
import {
  ArrowUpRight, BellRing, CalendarClock, Check, CheckCircle2, ChevronRight, Clock3, Copy, CreditCard,
  Eye, EyeOff, FileText, Gauge, LifeBuoy, Mail, MessageCircle, MessageSquare, Phone, RefreshCw, Smartphone,
} from 'lucide-react';
import toast from 'react-hot-toast';
import BrandLogo from '../BrandLogo';
import UserActivity from '../UserActivity';
import { actions, type Navigate } from '../consumerNavigation';
import { meterValue, readingDate } from '../../services/consumerMeterReadings';
import type { CommunicationPreferences } from '../../types';
import { useOverviewData, type Load, type Ticket, type Usage } from './useOverviewData';

export interface OverviewCustomer {
  holder: string;
  contactNumber: string;
  accountStatus: string;
  accountType: string;
  balance: number | null;
  payment: number | null;
  paidOn: string;
  paidDate: Date | null;
}

const MASK = '••••••';
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const rands = (value: number) => value.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
function ago(days: number) {
  if (days === 0) return 'today';
  if (days < 31) return `${days}d ago`;
  if (days < 365) return `${Math.floor(days / 30.4)}mo ago`;
  return `${Math.floor(days / 365)}y ago`;
}
const groupDigits = (value: string) => value.replace(/\s+/g, '').replace(/(.{4})(?=.)/g, '$1 ');

function useCountUp(target: number | null, duration = 1500) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (target == null) return;
    if (reducedMotion()) {
      setValue(target);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      setValue(target * (t === 1 ? 1 : 1 - Math.pow(2, -10 * t)));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);
  return value;
}

function Card({ className = '', style, children, label }: {
  className?: string; style?: CSSProperties; children: ReactNode; label?: string;
}) {
  return <section className={`co-card ${className}`} style={style} aria-label={label}>{children}</section>;
}

function Head({ title, children }: { title: string; children?: ReactNode }) {
  return <header className="co-head"><h2>{title}</h2>{children}</header>;
}

/** The account as a physical card that tilts towards the pointer. */
function WalletCard({ customer, accountNumber, hidden, due }: {
  customer: OverviewCustomer | null; accountNumber: string; hidden: boolean; due: Date;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const shown = useCountUp(customer?.balance ?? null);
  const [whole, cents] = rands(customer?.balance != null ? shown : 0).split('.');
  const active = customer?.accountStatus.trim().toLowerCase() === 'active';

  const tilt = (event: PointerEvent<HTMLDivElement>) => {
    const card = ref.current;
    if (!card || reducedMotion() || event.pointerType !== 'mouse') return;
    const box = card.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width;
    const y = (event.clientY - box.top) / box.height;
    card.style.setProperty('--rx', `${(0.5 - y) * 10}deg`);
    card.style.setProperty('--ry', `${(x - 0.5) * 14}deg`);
    card.style.setProperty('--gx', `${x * 100}%`);
    card.style.setProperty('--gy', `${y * 100}%`);
  };
  const reset = () => {
    ref.current?.style.setProperty('--rx', '0deg');
    ref.current?.style.setProperty('--ry', '0deg');
  };

  return (
    <div className="co-wallet-stage" onPointerMove={tilt} onPointerLeave={reset}>
      <div className="co-wallet" ref={ref}>
        <div className="co-wallet-mesh" aria-hidden><i /><i /><i /></div>
        <div className="co-wallet-glare" aria-hidden />
        <div className="co-wallet-top">
          <span className="co-wallet-brand"><BrandLogo className="h-7" /> STCT Group</span>
          {customer?.accountStatus && (
            <span className={`co-wallet-status ${active ? 'is-active' : ''}`}>{customer.accountStatus.toLowerCase()}</span>
          )}
        </div>
        <div className="co-wallet-balance">
          <span>Current balance</span>
          {customer?.balance != null ? (
            <strong>{hidden ? MASK : <><small>R</small>{whole}<em>.{cents}</em></>}</strong>
          ) : (
            <strong className="is-muted">Unavailable</strong>
          )}
        </div>
        <div className="co-wallet-foot">
          <div>
            <span>Account holder</span>
            <b>{customer?.holder || '—'}</b>
          </div>
          <div>
            <span>Account</span>
            <b className="co-mono">{accountNumber ? groupDigits(accountNumber) : 'Not linked'}</b>
          </div>
          <div className="co-wallet-due">
            <span>Due</span>
            <b>{format(due, 'd MMM')}</b>
          </div>
        </div>
      </div>
    </div>
  );
}

function DueRing({ daysLeft, total }: { daysLeft: number; total: number }) {
  const size = 132, stroke = 9, radius = (size - stroke) / 2, length = 2 * Math.PI * radius;
  const shown = useCountUp(Math.max(0, Math.min(1, daysLeft / total)), 1300);
  return (
    <div className="co-ring" role="img" aria-label={`${daysLeft} days until the due date`}>
      <svg viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={radius} strokeWidth={stroke} className="co-ring-track" />
        <circle cx={size / 2} cy={size / 2} r={radius} strokeWidth={stroke} className="co-ring-value"
          strokeDasharray={length} strokeDashoffset={length * (1 - shown)} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </svg>
      <div><strong>{daysLeft}</strong><span>{daysLeft === 1 ? 'day left' : 'days left'}</span></div>
    </div>
  );
}

function Hero({ customer, accountNumber, hidden, setHidden, navigate, retry, now }: {
  customer: OverviewCustomer | null; accountNumber: string; hidden: boolean; setHidden: (v: boolean) => void;
  navigate: Navigate; retry: () => void; now: Date;
}) {
  const due = lastDayOfMonth(now);
  const daysLeft = Math.max(0, differenceInCalendarDays(due, now));
  const balance = customer?.balance ?? null;
  const settled = balance != null && balance <= 0;
  const paidAgo = customer?.paidDate ? differenceInCalendarDays(now, customer.paidDate) : null;
  const money = (value: number | null) => (value == null ? 'Unavailable' : hidden ? MASK : `R ${rands(value)}`);

  return (
    <Card className="co-hero" label="Account balance">
      <WalletCard customer={customer} accountNumber={accountNumber} hidden={hidden} due={due} />
      <div className="co-hero-side">
        <div className="co-hero-status">
          {customer == null ? (
            <>
              <span className="co-pill is-muted"><RefreshCw size={13} /> Not loaded</span>
              <h3>We couldn’t load your account</h3>
              <p>{accountNumber ? 'Check your connection and try again.' : 'No municipal account is linked to this profile yet.'}</p>
            </>
          ) : settled ? (
            <>
              <span className="co-pill is-good"><CheckCircle2 size={13} /> All paid up</span>
              <h3>{balance! < 0 ? `${money(-balance!)} in credit` : 'Nothing owing'}</h3>
              <p>Your next statement closes on {format(due, 'd MMMM')}.</p>
            </>
          ) : (
            <>
              <span className="co-pill is-due"><CalendarClock size={13} /> Due {format(due, 'd MMMM')}</span>
              <h3>{daysLeft === 0 ? 'Payment is due today' : `Pay within ${daysLeft} day${daysLeft === 1 ? '' : 's'}`}</h3>
              <p>Paying before the due date keeps your account in good standing.</p>
            </>
          )}
        </div>
        {customer != null && !settled && <DueRing daysLeft={daysLeft} total={getDaysInMonth(now)} />}
        <dl className="co-hero-facts">
          <div><dt>Last payment</dt><dd>{customer ? money(customer.payment != null ? Math.abs(customer.payment) : null) : '—'}</dd></div>
          <div><dt>Paid on</dt><dd>{customer?.paidOn || '—'}{paidAgo != null && paidAgo >= 0 && <small>{ago(paidAgo)}</small>}</dd></div>
        </dl>
        <div className="co-hero-actions">
          {customer == null ? (
            <>
              {accountNumber && <button className="is-primary" onClick={retry}><RefreshCw size={16} /> Try again</button>}
              <button onClick={() => navigate('help')}><LifeBuoy size={16} /> Get help</button>
            </>
          ) : (
            <>
              <button className="is-primary" onClick={() => navigate('payment')}><CreditCard size={16} /> Pay now</button>
              <button onClick={() => navigate('statements')}><FileText size={16} /> Statement</button>
            </>
          )}
          {customer?.balance != null && (
            <button className="co-icon-btn" onClick={() => setHidden(!hidden)} aria-label={hidden ? 'Show amounts' : 'Hide amounts'}
              title={hidden ? 'Show amounts' : 'Hide amounts'}>
              {hidden ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          )}
        </div>
      </div>
    </Card>
  );
}

const actionHints: Record<string, string> = {
  submit: 'Log this month’s meter',
  arrangement: 'Spread what you owe',
  query: 'We’ll get back to you',
  indigent: 'Municipal support',
};

function QuickTiles({ navigate }: { navigate: Navigate }) {
  return (
    <Card className="co-tiles" label="Quick actions" style={{ '--d': '80ms' } as CSSProperties}>
      <Head title="Quick actions" />
      <div className="co-tile-grid">
        {actions.map(({ id, label, icon: Icon, color }, i) => (
          <button key={id} className={`co-tile ${color}`} onClick={() => navigate(id)} style={{ '--i': i } as CSSProperties}
            title={id === 'indigent' ? 'Apply for indigent status' : label}>
            <span className="co-tile-icon"><Icon size={19} /></span>
            <ArrowUpRight size={15} className="co-tile-go" />
            <strong>{label}</strong>
            <small>{actionHints[id]}</small>
          </button>
        ))}
      </div>
    </Card>
  );
}

function UsageChart({ usage, navigate }: { usage: Load<Usage>; navigate: Navigate }) {
  const data = usage.data;
  const months = data?.months ?? [];
  const values = months.map(m => m.consumption).filter((v): v is number => v != null);
  const max = Math.max(1, ...values);
  const average = values.length ? values.reduce((s, v) => s + v, 0) / values.length : null;
  const latestIndex = months.reduce((found, m, i) => (m.consumption != null ? i : found), -1);
  const previous = months.slice(0, latestIndex).reverse().find(m => m.consumption != null)?.consumption ?? null;
  const latest = latestIndex >= 0 ? months[latestIndex].consumption : null;
  const change = latest != null && previous ? ((latest - previous) / previous) * 100 : null;
  const units = data?.units ?? 'units';

  return (
    <Card className="co-usage" label="Meter usage" style={{ '--d': '140ms' } as CSSProperties}>
      <Head title="Usage">
        <button className="co-link" onClick={() => navigate('readings')}>All readings <ChevronRight size={14} /></button>
      </Head>
      {usage.status === 'loading' ? <div className="co-skeleton" aria-hidden><span /><span /><span /></div>
        : usage.status === 'error' ? (
          <div className="co-empty"><Gauge size={22} /><p>Your readings couldn’t be loaded right now.</p></div>
        ) : values.length === 0 ? (
          <div className="co-usage-empty">
            <div className="co-bars is-ghost" aria-hidden>
              {[38, 52, 46, 61, 55, 70, 64, 58, 73, 66, 79, 72].map((h, i) => (
                <div key={i} className="co-bar"><div className="co-bar-track"><span className="co-bar-fill" style={{ '--h': `${h}%`, '--i': i } as CSSProperties} /></div></div>
              ))}
            </div>
            <div className="co-empty">
              <Gauge size={22} />
              <p><strong>No readings yet.</strong> Your monthly usage appears here once your meter has been read.</p>
              <button className="co-chip-btn" onClick={() => navigate('submit')}>Submit a reading</button>
            </div>
          </div>
        ) : (
          <>
            <div className="co-usage-figures">
              <div>
                <strong>{meterValue(latest)}</strong><span>{units} last month</span>
              </div>
              {change != null && Number.isFinite(change) && (
                <span className={`co-delta ${change > 0 ? 'up' : 'down'}`}>{change > 0 ? '▲' : '▼'} {Math.abs(change).toFixed(0)}% vs previous</span>
              )}
              {average != null && <span className="co-usage-avg">12-month average {meterValue(Math.round(average))} {units}</span>}
              <button className="co-chip-btn" onClick={() => navigate('submit')}><Gauge size={14} /> Submit reading</button>
            </div>
            <div className="co-bars" role="list" aria-label={`Monthly consumption in ${units}`}>
              {months.map((month, i) => (
                <div key={month.period} role="listitem" tabIndex={0} className={`co-bar ${i === latestIndex ? 'is-latest' : ''}`}
                  aria-label={`${format(new Date(month.period + '-01T12:00:00'), 'MMMM yyyy')}: ${month.consumption == null ? 'no reading' : `${meterValue(month.consumption)} ${units}`}`}>
                  <div className="co-bar-track">
                    {month.consumption == null
                      ? <span className="co-bar-gap" />
                      : <span className="co-bar-fill" style={{ '--h': `${(month.consumption / max) * 100}%`, '--i': i } as CSSProperties} />}
                  </div>
                  <span className="co-bar-label">{format(new Date(month.period + '-01T12:00:00'), 'MMM')}</span>
                  <span className="co-bar-tip" role="tooltip">
                    <b>{format(new Date(month.period + '-01T12:00:00'), 'MMMM yyyy')}</b>
                    {month.consumption == null ? 'No reading' : `${meterValue(month.consumption)} ${units}`}
                  </span>
                </div>
              ))}
            </div>
            {data?.latest && (
              <p className="co-usage-meta">
                Meter {data.latest.meterNumber || '—'} · last read {readingDate(data.latest.date)}
              </p>
            )}
          </>
        )}
    </Card>
  );
}

const ticketStatus: Record<string, [string, string, typeof Clock3]> = {
  open: ['Received', 'is-due', Clock3],
  active: ['In progress', 'is-info', RefreshCw],
  resolved: ['Resolved', 'is-good', Check],
};

function Tickets({ tickets, navigate }: { tickets: Load<Ticket[]>; navigate: Navigate }) {
  return (
    <Card className="co-tickets" label="My queries" style={{ '--d': '260ms' } as CSSProperties}>
      <Head title="My queries">
        <button className="co-link" onClick={() => navigate('query')}>View all <ChevronRight size={14} /></button>
      </Head>
      {tickets.status === 'loading' ? <div className="co-skeleton" aria-hidden><span /><span /></div>
        : tickets.status === 'error' || !tickets.data?.length ? (
          <div className="co-empty">
            <MessageSquare size={22} />
            <p>{tickets.status === 'error' ? 'Your queries couldn’t be loaded.' : 'No queries yet. Ask us anything about your account.'}</p>
            <button className="co-chip-btn" onClick={() => navigate('query')}>Log a query</button>
          </div>
        ) : (
          <ul className="co-ticket-list">
            {tickets.data.map(ticket => {
              const [label, tone, Icon] = ticketStatus[ticket.status.toLowerCase()] ?? ticketStatus.open;
              return (
                <li key={ticket.id}>
                  <div>
                    <strong>{ticket.type}</strong>
                    <span>{ticket.reference ? `#${ticket.reference}` : 'Reference pending'}{ticket.submitted && ` · ${format(ticket.submitted, 'd MMM')}`}</span>
                  </div>
                  <span className={`co-pill ${tone}`}><Icon size={12} /> {label}</span>
                </li>
              );
            })}
          </ul>
        )}
    </Card>
  );
}

function AccountPanel({ customer, accountNumber, preferences, navigate }: {
  customer: OverviewCustomer | null; accountNumber: string; preferences: CommunicationPreferences; navigate: Navigate;
}) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(accountNumber);
      toast.success('Account number copied');
    } catch {
      toast.error('Could not copy. Select the account number to copy it manually.');
    }
  };
  const status = customer?.accountStatus.trim();
  const channels = [
    { key: 'sms', label: 'SMS', icon: Smartphone, on: preferences.sms.enabled },
    { key: 'whatsapp', label: 'WhatsApp', icon: MessageCircle, on: preferences.whatsapp.enabled },
    { key: 'email', label: 'Email', icon: Mail, on: preferences.email.enabled },
  ];
  return (
    <Card className="co-account" label="Account details" style={{ '--d': '200ms' } as CSSProperties}>
      <Head title="Account">
        <button className="co-link" onClick={() => navigate('account')}>Manage <ChevronRight size={14} /></button>
      </Head>
      <div className="co-account-id">
        <span className="co-avatar">{(customer?.holder || '?').split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase()}</span>
        <div>
          <strong>{customer?.holder || 'Account holder'}</strong>
          <span>{customer?.accountType || 'Municipal account'}</span>
        </div>
      </div>
      <dl className="co-facts">
        <div>
          <dt>Account number</dt>
          <dd className="co-mono">
            {accountNumber || 'Not linked'}
            {accountNumber && <button onClick={copy} aria-label="Copy account number" title="Copy"><Copy size={13} /></button>}
          </dd>
        </div>
        <div>
          <dt>Status</dt>
          <dd>{status ? <span className={`co-pill ${status.toLowerCase() === 'active' ? 'is-good' : 'is-muted'}`}>{status.toLowerCase()}</span> : 'Unavailable'}</dd>
        </div>
        <div>
          <dt>Contact</dt>
          <dd>{customer?.contactNumber ? <><Phone size={12} /> {customer.contactNumber}</> : 'Not on file'}</dd>
        </div>
      </dl>
      <div className="co-channels">
        <span className="co-label"><BellRing size={12} /> Notifications</span>
        <div>
          {channels.map(({ key, label, icon: Icon, on }) => (
            <span key={key} className={`co-channel ${on ? 'is-on' : ''}`} title={`${label} ${on ? 'on' : 'off'}`}>
              <Icon size={13} /> {label}
            </span>
          ))}
        </div>
      </div>
      <button className="co-help" onClick={() => navigate('help')}>
        <span className="co-help-icon"><LifeBuoy size={17} /></span>
        <span><strong>Need a hand?</strong><small>Guides, FAQs and contact details</small></span>
        <ChevronRight size={16} />
      </button>
    </Card>
  );
}

export default function ConsumerOverview({ customer, accountNumber, preferences, navigate, retry, updatedAt, now }: {
  customer: OverviewCustomer | null;
  accountNumber: string;
  preferences: CommunicationPreferences;
  navigate: Navigate;
  retry: () => void;
  updatedAt: Date | null;
  now: Date;
}) {
  const [hidden, setHiddenState] = useState(() => sessionStorage.getItem('hideAmounts') === 'true');
  const setHidden = (value: boolean) => {
    sessionStorage.setItem('hideAmounts', String(value));
    setHiddenState(value);
  };
  const { usage, tickets } = useOverviewData(accountNumber);

  return (
    <div className="co-grid">
      <Hero customer={customer} accountNumber={accountNumber} hidden={hidden} setHidden={setHidden}
        navigate={navigate} retry={retry} now={now} />
      <QuickTiles navigate={navigate} />
      <UsageChart usage={usage} navigate={navigate} />
      <AccountPanel customer={customer} accountNumber={accountNumber} preferences={preferences} navigate={navigate} />
      <Card className="co-activity" label="Recent activity" style={{ '--d': '320ms' } as CSSProperties}>
        <Head title="Recent activity">
          <button className="co-link" onClick={() => navigate('activities')}>View all <ChevronRight size={14} /></button>
        </Head>
        <div className="co-activity-list">
          <UserActivity itemLimit={3}
            externalActivities={updatedAt ? [{ id: 'preferences', type: 'preferences', date: updatedAt }] : undefined} />
        </div>
      </Card>
      <Tickets tickets={tickets} navigate={navigate} />
    </div>
  );
}
