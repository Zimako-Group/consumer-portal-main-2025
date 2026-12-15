import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipProps } from 'recharts';
import { format } from 'date-fns';
import {
  ArrowUpRight, BellRing, ChevronRight, CircleDollarSign, Gauge, Mail, MessageSquare, RefreshCw,
  Send, UsersRound, Wallet, Zap,
} from 'lucide-react';
import { activityStyle } from '../../utils/activityFeed';
import type { View } from './views';
import type { CommandCenterData, Slice } from './useCommandCenterData';

const MASK = '••••••';
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const whole = (value: number) => Math.round(value).toLocaleString('en-GB');
const rand = (value: number) => 'R ' + whole(value);
const compactRand = (value: number) =>
  'R ' + new Intl.NumberFormat('en-GB', { notation: 'compact', maximumFractionDigits: 1 }).format(value);
function ago(date: Date) {
  const seconds = (Date.now() - date.getTime()) / 1000;
  if (seconds < 60) return 'now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d`;
  return format(date, 'd MMM');
}
const pct = (part: number, total: number) => (total > 0 ? (part / total) * 100 : 0);

/** Eases a number up from zero when it first arrives. */
function useCountUp(target: number | null, duration = 1400) {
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

function CountUp({ value, render }: { value: number | null; render: (n: number) => string }) {
  return <>{render(useCountUp(value))}</>;
}

/** A card whose border and glow follow the pointer. */
function Panel({ className = '', style, children, label }: {
  className?: string; style?: CSSProperties; children: ReactNode; label?: string;
}) {
  const ref = useRef<HTMLElement>(null);
  const track = (event: PointerEvent<HTMLElement>) => {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    ref.current!.style.setProperty('--mx', `${event.clientX - box.left}px`);
    ref.current!.style.setProperty('--my', `${event.clientY - box.top}px`);
  };
  return (
    <section ref={ref} className={`cc-panel ${className}`} style={style} onPointerMove={track} aria-label={label}>
      {children}
    </section>
  );
}

function PanelHead({ title, kicker, children }: { title: string; kicker?: ReactNode; children?: ReactNode }) {
  return (
    <header className="cc-head">
      <div>
        <h2>{title}</h2>
        {kicker && <p>{kicker}</p>}
      </div>
      {children}
    </header>
  );
}

function Failed({ retry, what }: { retry: () => void; what: string }) {
  return (
    <div className="cc-failed">
      <p>Couldn’t load {what}.</p>
      <button onClick={retry}><RefreshCw size={14} /> Try again</button>
    </div>
  );
}

function Skeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div className="cc-skeleton" aria-hidden>
      {Array.from({ length: lines }, (_, i) => <span key={i} style={{ width: `${88 - i * 17}%` }} />)}
    </div>
  );
}

function Ring({ value, size = 64, stroke = 6, className = '' }: {
  value: number; size?: number; stroke?: number; className?: string;
}) {
  const radius = (size - stroke) / 2;
  const length = 2 * Math.PI * radius;
  const shown = useCountUp(Math.max(0, Math.min(1, value)), 1600);
  return (
    <svg className={`cc-ring ${className}`} width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
      <circle cx={size / 2} cy={size / 2} r={radius} strokeWidth={stroke} className="cc-ring-track" />
      <circle cx={size / 2} cy={size / 2} r={radius} strokeWidth={stroke} className="cc-ring-value"
        strokeDasharray={length} strokeDashoffset={length * (1 - shown)}
        transform={`rotate(-90 ${size / 2} ${size / 2})`} />
    </svg>
  );
}

function Hero({ data, hidden, navigate, retry }: {
  data: CommandCenterData['portfolio']; hidden: boolean; navigate: (view: View) => void; retry: () => void;
}) {
  const p = data.data;
  const value = useCountUp(p ? p.bookValue : null, 1800);
  const [rands, cents] = value.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).split('.');
  const paying = p ? pct(p.paying, p.accounts) : 0;

  return (
    <section className="cc-hero" aria-label="Municipal book value">
      <div className="cc-aurora" aria-hidden><i /><i /><i /></div>
      <div className="cc-hero-grid" aria-hidden />
      <div className="cc-hero-body">
        <div className="cc-eyebrow">
          <CircleDollarSign size={15} /> Municipal book value
          <span className="cc-live"><span /> Live</span>
        </div>
        {data.status === 'error' ? (
          <div className="cc-hero-failed">
            <strong>Book value unavailable</strong>
            <button onClick={retry}><RefreshCw size={15} /> Try again</button>
          </div>
        ) : (
          <>
            <div className={`cc-hero-amount ${p ? '' : 'is-loading'}`}>
              {hidden ? MASK : <><small>R</small>{rands}<em>.{cents}</em></>}
            </div>
            <p className="cc-hero-sub">
              {p ? <>Owed across <b>{whole(p.owing)}</b> accounts · <b>{whole(p.inCredit)}</b> in credit</> : 'Totalling every account balance…'}
            </p>
            <dl className="cc-hero-stats">
              <div><dt>Accounts</dt><dd>{p ? <CountUp value={p.accounts} render={whole} /> : '—'}</dd></div>
              <div><dt>Average owed</dt><dd>{p ? (hidden ? MASK : rand(p.owing ? p.bands.reduce((s, b) => s + b.value, 0) / p.owing : 0)) : '—'}</dd></div>
              <div><dt>Largest balance</dt><dd>{p?.topDebtors[0] ? (hidden ? MASK : compactRand(p.topDebtors[0].balance)) : '—'}</dd></div>
            </dl>
            <div className="cc-hero-actions">
              <button onClick={() => navigate('reports')}>Open reports <ArrowUpRight size={16} /></button>
              <button onClick={() => navigate('payment-reminder')}><BellRing size={16} /> Send reminders</button>
            </div>
          </>
        )}
      </div>
      <div className="cc-orbit" aria-hidden={!p}>
        <div className="cc-orbit-rings" aria-hidden><i /><i /><i /></div>
        <Ring value={paying / 100} size={176} stroke={11} className="cc-hero-ring" />
        <div className="cc-orbit-label">
          <strong>{p ? <CountUp value={paying} render={n => `${n.toFixed(0)}%`} /> : '—'}</strong>
          <span>accounts paying</span>
        </div>
      </div>
    </section>
  );
}

function Kpi({ icon, tone, label, slice, value, sub, ring, retry, delay }: {
  icon: ReactNode; tone: string; label: string; slice: Slice<unknown>; value: ReactNode; sub: ReactNode;
  ring?: number; retry: () => void; delay: number;
}) {
  return (
    <Panel className="cc-kpi" style={{ '--d': `${delay}ms` } as CSSProperties} label={label}>
      <div className="cc-kpi-top">
        <span className={`cc-tile ${tone}`}>{icon}</span>
        <span className="cc-kpi-label">{label}</span>
        {ring != null && slice.status === 'ready' && <Ring value={ring} size={40} stroke={4} />}
      </div>
      {slice.status === 'error' ? (
        <button className="cc-kpi-retry" onClick={retry}><RefreshCw size={13} /> Unavailable · retry</button>
      ) : slice.status === 'loading' ? (
        <Skeleton lines={2} />
      ) : (
        <>
          <div className="cc-kpi-value">{value}</div>
          <div className="cc-kpi-sub">{sub}</div>
        </>
      )}
    </Panel>
  );
}

function PulseTooltip({ active, payload }: TooltipProps<number, string>) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload as { label: string; count: number };
  return (
    <div className="cc-tooltip">
      <span>{point.label}</span>
      <strong>{whole(point.count)} events</strong>
    </div>
  );
}

const ranges = [7, 14, 30] as const;

function Pulse({ slice, dark, retry }: { slice: CommandCenterData['pulse']; dark: boolean; retry: () => void }) {
  const [days, setDays] = useState<(typeof ranges)[number]>(14);
  const series = useMemo(() => slice.data?.slice(-days) ?? [], [slice.data, days]);
  const total = series.reduce((sum, p) => sum + p.count, 0);
  const prior = slice.data && days < 30 ? slice.data.slice(-days * 2, -days).reduce((s, p) => s + p.count, 0) : null;
  const change = prior ? ((total - prior) / prior) * 100 : null;
  const peak = series.reduce((best, p) => (p.count > (best?.count ?? -1) ? p : best), series[0]);
  const color = dark ? '#8fb0ff' : '#2a5bd7';

  return (
    <Panel className="cc-pulse" style={{ '--d': '160ms' } as CSSProperties} label="Portal activity">
      <PanelHead title="Portal pulse" kicker="Every tracked event across the portal">
        <div className="cc-segment" role="group" aria-label="Time range">
          {ranges.map(range => (
            <button key={range} aria-pressed={days === range} onClick={() => setDays(range)}>{range}D</button>
          ))}
        </div>
      </PanelHead>
      {slice.status === 'error' ? <Failed retry={retry} what="portal activity" /> : slice.status === 'loading' ? <Skeleton lines={4} /> : (
        <>
          <div className="cc-pulse-figures">
            <strong><CountUp value={total} render={whole} /></strong>
            <span>events in {days} days</span>
            {change != null && Number.isFinite(change) && (
              <span className={`cc-delta ${change >= 0 ? 'up' : 'down'}`}>
                {change >= 0 ? '▲' : '▼'} {Math.abs(change).toFixed(1)}% vs prior {days} days
              </span>
            )}
            {peak && peak.count > 0 && <span className="cc-peak">Peak {peak.label} · {whole(peak.count)}</span>}
          </div>
          <div className="cc-chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series} margin={{ top: 8, right: 4, bottom: 0, left: -18 }}>
                <defs>
                  <linearGradient id="cc-pulse-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={color} stopOpacity={dark ? 0.38 : 0.26} />
                    <stop offset="100%" stopColor={color} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke={dark ? '#262b3a' : '#eceef4'} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={28}
                  tick={{ fontSize: 11, fill: dark ? '#7d859a' : '#8a91a3' }} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={44}
                  tick={{ fontSize: 11, fill: dark ? '#7d859a' : '#8a91a3' }} />
                <Tooltip content={<PulseTooltip />} cursor={{ stroke: dark ? '#4b5470' : '#c5cbe0', strokeWidth: 1 }} />
                <Area type="monotone" dataKey="count" stroke={color} strokeWidth={2} fill="url(#cc-pulse-fill)"
                  activeDot={{ r: 5, strokeWidth: 2, stroke: dark ? '#141824' : '#fff', fill: color }}
                  isAnimationActive={!reducedMotion()} animationDuration={1200} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </Panel>
  );
}

function DebtBands({ slice, hidden, retry }: { slice: CommandCenterData['portfolio']; hidden: boolean; retry: () => void }) {
  const [measure, setMeasure] = useState<'count' | 'value'>('count');
  const bands = slice.data?.bands ?? [];
  const max = Math.max(1, ...bands.map(b => b[measure]));
  const top = bands.reduce((best, b, i) => (b[measure] > bands[best][measure] ? i : best), 0);
  const show = (n: number) => (measure === 'count' ? whole(n) : hidden ? MASK : compactRand(n));

  return (
    <Panel className="cc-bands" style={{ '--d': '220ms' } as CSSProperties} label="Debt by balance band">
      <PanelHead title="Debt profile" kicker="Accounts by balance owed (R)">
        <div className="cc-segment" role="group" aria-label="Measure">
          <button aria-pressed={measure === 'count'} onClick={() => setMeasure('count')}>#</button>
          <button aria-pressed={measure === 'value'} onClick={() => setMeasure('value')}>R</button>
        </div>
      </PanelHead>
      {slice.status === 'error' ? <Failed retry={retry} what="balances" /> : slice.status === 'loading' ? <Skeleton lines={4} /> : (
        <div className="cc-columns" role="list">
          {bands.map((band, i) => (
            <div className="cc-column" role="listitem" key={band.label} tabIndex={0}
              aria-label={`${band.label}: ${whole(band.count)} accounts, ${hidden ? 'amount hidden' : rand(band.value)}`}>
              <span className={`cc-column-value ${i === top ? 'is-top' : ''}`}>{show(band[measure])}</span>
              <div className="cc-column-track">
                <div className={`cc-column-bar step-${i}`} style={{ '--h': `${(band[measure] / max) * 100}%`, '--d': `${i * 70}ms` } as CSSProperties} />
              </div>
              <span className="cc-column-label">{band.label}</span>
              <div className="cc-column-tip" role="tooltip">
                <b>{band.label}</b>
                <span>{whole(band.count)} accounts</span>
                <span>{hidden ? MASK : rand(band.value)}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

function Pipeline({ slice, navigate, retry }: { slice: CommandCenterData['pipeline']; navigate: (v: View) => void; retry: () => void }) {
  const q = slice.data;
  const total = q ? q.open + q.active + q.resolved : 0;
  const parts = q ? [
    { key: 'open', label: 'Open', value: q.open },
    { key: 'active', label: 'In progress', value: q.active },
    { key: 'resolved', label: 'Resolved', value: q.resolved },
  ] : [];

  return (
    <Panel className="cc-pipeline" style={{ '--d': '280ms' } as CSSProperties} label="Query pipeline">
      <PanelHead title="Query pipeline">
        <button className="cc-link" onClick={() => navigate('queries')}>Manage <ChevronRight size={14} /></button>
      </PanelHead>
      {slice.status === 'error' ? <Failed retry={retry} what="queries" /> : slice.status === 'loading' ? <Skeleton lines={4} /> : (
        <>
          <div className="cc-pipeline-figure">
            <strong><CountUp value={pct(q!.resolved, total)} render={n => `${n.toFixed(0)}%`} /></strong>
            <span>resolved<br />of {whole(total)} queries</span>
          </div>
          <div className="cc-stack" aria-hidden>
            {parts.filter(p => p.value > 0).map(p => (
              <span key={p.key} className={`q-${p.key}`} style={{ flexGrow: p.value }} title={`${p.label}: ${p.value}`} />
            ))}
            {total === 0 && <span className="q-empty" style={{ flexGrow: 1 }} />}
          </div>
          <ul className="cc-legend">
            {parts.map(p => (
              <li key={p.key}>
                <i className={`q-${p.key}`} />{p.label}
                <b>{whole(p.value)}</b>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}

function Feed({ slice }: { slice: CommandCenterData['feed'] }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick(n => n + 1), 30_000);
    return () => clearInterval(timer);
  }, []);
  return (
    <Panel className="cc-feed" style={{ '--d': '340ms' } as CSSProperties} label="Live activity">
      <PanelHead title="Live activity" kicker="Streaming from the portal">
        <span className="cc-live is-solid"><span /> Live</span>
      </PanelHead>
      {slice.status === 'error' ? <div className="cc-failed"><p>The live feed is unavailable.</p></div>
        : slice.status === 'loading' ? <Skeleton lines={5} /> : slice.data!.length === 0 ? (
          <div className="cc-failed"><p>No activity yet.</p></div>
        ) : (
          <ol className="cc-events">
            {slice.data!.map(item => {
              const [Icon, title, color] = activityStyle(item.action);
              return (
                <li key={item.id}>
                  <span className={`cc-event-icon ${color}`}><Icon size={15} /></span>
                  <div>
                    <strong>{title}</strong>
                    <span>{item.who}{item.component && ` · ${item.component}`}</span>
                  </div>
                  <time dateTime={item.date?.toISOString()} title={item.date ? format(item.date, 'd MMM yyyy, HH:mm') : undefined}>
                    {item.date ? ago(item.date) : 'now'}
                  </time>
                </li>
              );
            })}
          </ol>
        )}
    </Panel>
  );
}

function Debtors({ slice, hidden, navigate, retry }: {
  slice: CommandCenterData['portfolio']; hidden: boolean; navigate: (v: View) => void; retry: () => void;
}) {
  const debtors = slice.data?.topDebtors ?? [];
  const max = debtors[0]?.balance || 1;
  return (
    <Panel className="cc-debtors" style={{ '--d': '400ms' } as CSSProperties} label="Largest balances">
      <PanelHead title="Largest balances" kicker="Top accounts by amount owed">
        <button className="cc-link" onClick={() => navigate('reports')}>Reports <ChevronRight size={14} /></button>
      </PanelHead>
      {slice.status === 'error' ? <Failed retry={retry} what="balances" /> : slice.status === 'loading' ? <Skeleton lines={5} /> : (
        <ol className="cc-ranks">
          {debtors.map((d, i) => (
            <li key={d.account}>
              <span className="cc-rank">{String(i + 1).padStart(2, '0')}</span>
              <div className="cc-rank-who">
                <strong title={d.name}>{d.name}</strong>
                <span>{d.account}</span>
              </div>
              <div className="cc-rank-amount">
                <b>{hidden ? MASK : rand(d.balance)}</b>
                <span className="cc-rank-bar"><i style={{ '--w': `${(d.balance / max) * 100}%`, '--d': `${i * 80}ms` } as CSSProperties} /></span>
              </div>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

function Comms({ slice, navigate, retry }: { slice: CommandCenterData['comms']; navigate: (v: View) => void; retry: () => void }) {
  const c = slice.data;
  const rows = c ? [
    { label: 'SMS', value: c.sms, icon: Send, view: 'bulk-sms-dashboard' as View, tone: 'azure' },
    { label: 'Email', value: c.email, icon: Mail, view: 'bulk-email-dashboard' as View, tone: 'violet' },
    { label: 'WhatsApp', value: c.whatsapp, icon: MessageSquare, view: 'whatsapp-dashboard' as View, tone: 'teal' },
  ] : [];
  const total = rows.reduce((s, r) => s + r.value, 0);
  const max = Math.max(1, ...rows.map(r => r.value));
  return (
    <Panel className="cc-comms" style={{ '--d': '460ms' } as CSSProperties} label="Communications this month">
      <PanelHead title="Outreach" kicker={`Messages sent in ${format(new Date(), 'MMMM')}`} />
      {slice.status === 'error' ? <Failed retry={retry} what="communication stats" /> : slice.status === 'loading' ? <Skeleton lines={4} /> : (
        <>
          <div className="cc-comms-total"><strong><CountUp value={total} render={whole} /></strong><span>messages</span></div>
          <ul className="cc-channels">
            {rows.map(({ label, value, icon: Icon, view, tone }) => (
              <li key={label}>
                <button onClick={() => navigate(view)}>
                  <span className={`cc-event-icon ${tone}`}><Icon size={15} /></span>
                  <span className="cc-channel-name">{label}</span>
                  <span className="cc-channel-bar"><i style={{ '--w': `${(value / max) * 100}%` } as CSSProperties} /></span>
                  <b>{whole(value)}</b>
                  <ArrowUpRight size={14} className="cc-channel-go" />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}

export default function CommandCenter({ data, hidden, dark, navigate }: {
  data: CommandCenterData; hidden: boolean; dark: boolean; navigate: (view: View) => void;
}) {
  const { portfolio, meters, portalUsers, refresh } = data;
  const p = portfolio.data;
  const m = meters.data;

  return (
    <div className="cc-grid">
      <Hero data={portfolio} hidden={hidden} navigate={navigate} retry={refresh} />
      <div className="cc-kpis">
        <Kpi icon={<UsersRound size={19} />} tone="violet" label="Active accounts" slice={portfolio} delay={60}
          ring={p ? p.active / Math.max(1, p.accounts) : undefined} retry={refresh}
          value={p && <CountUp value={p.active} render={whole} />}
          sub={p && <>{pct(p.active, p.accounts).toFixed(1)}% of {whole(p.accounts)}</>} />
        <Kpi icon={<Wallet size={19} />} tone="teal" label="Latest payments" slice={portfolio} delay={100} retry={refresh}
          value={p && (hidden ? MASK : <CountUp value={p.payments} render={compactRand} />)}
          sub={p && <>last payment on {whole(p.paying)} accounts</>} />
        <Kpi icon={<Gauge size={19} />} tone="amber" label="Metered consumption" slice={meters} delay={140} retry={refresh}
          value={m && <><CountUp value={m.consumption} render={n => new Intl.NumberFormat('en-GB', { notation: 'compact', maximumFractionDigits: 1 }).format(n)} /><small> kWh</small></>}
          sub={m && <>{whole(m.meters)} meters · {format(m.period, 'MMM yyyy')}</>} />
        <Kpi icon={<Zap size={19} />} tone="azure" label="Portal users" slice={portalUsers} delay={180} retry={refresh}
          value={portalUsers.data != null && <CountUp value={portalUsers.data} render={whole} />}
          sub="signed in this fortnight" />
      </div>
      <Pulse slice={data.pulse} dark={dark} retry={refresh} />
      <DebtBands slice={portfolio} hidden={hidden} retry={refresh} />
      <Pipeline slice={data.pipeline} navigate={navigate} retry={refresh} />
      <Feed slice={data.feed} />
      <Debtors slice={portfolio} hidden={hidden} navigate={navigate} retry={refresh} />
      <Comms slice={data.comms} navigate={navigate} retry={refresh} />
    </div>
  );
}
