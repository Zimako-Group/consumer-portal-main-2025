import { useEffect, useId, useRef, useState } from 'react';
import type { QueryDocumentSnapshot } from 'firebase/firestore';
import { ArrowDown, CreditCard, Gauge, History, List, MessageSquare, MoreHorizontal, Search, UserRound, X, type LucideIcon } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  activityCategories, activityStyle, fetchActivityBatch, sortActivity, type Activity, type ActivityBatch,
} from '../utils/activityFeed';
import '../styles/activityPage.css';

type Filter = 'all' | keyof typeof activityCategories;
type ActivityRequest = { cursor?: QueryDocumentSnapshot };
type ActivityResponse = ActivityBatch & { request: ActivityRequest; failed?: boolean };

const timeZone = 'Africa/Johannesburg';
const dayFormat = new Intl.DateTimeFormat('en-ZA', { dateStyle: 'full', timeZone });
const dayNumber = new Intl.DateTimeFormat('en-ZA', { day: '2-digit', timeZone });
const monthAndYear = new Intl.DateTimeFormat('en-ZA', { month: 'short', year: 'numeric', timeZone });
const weekday = new Intl.DateTimeFormat('en-ZA', { weekday: 'long', timeZone });
const timeFormat = new Intl.DateTimeFormat('en-ZA', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone });
const filters: { id: Filter; label: string; icon: LucideIcon }[] = [
  { id: 'all', label: 'All activity', icon: List },
  { id: 'account', label: activityCategories.account, icon: UserRound },
  { id: 'billing', label: activityCategories.billing, icon: CreditCard },
  { id: 'readings', label: activityCategories.readings, icon: Gauge },
  { id: 'queries', label: activityCategories.queries, icon: MessageSquare },
  { id: 'other', label: activityCategories.other, icon: MoreHorizontal },
];

function ActivityDate({ day, date }: { day: string; date: Date | null }) {
  return (
    <h3 className="activity-date">
      {date ? (
        <>
          <span className="sr-only">{day}</span>
          <span className="activity-date-number" aria-hidden="true">{dayNumber.format(date)}</span>
          <span className="activity-date-month" aria-hidden="true">{monthAndYear.format(date)}</span>
          <span className="activity-date-weekday" aria-hidden="true">{weekday.format(date)}</span>
        </>
      ) : <span className="activity-date-month">{day}</span>}
    </h3>
  );
}

function ActivityTimeline({ items }: { items: Activity[] }) {
  const groups = new Map<string, Activity[]>();
  for (const item of items) {
    const day = item.date ? dayFormat.format(item.date) : 'Date unavailable';
    const group = groups.get(day);
    if (group) group.push(item);
    else groups.set(day, [item]);
  }

  return (
    <div className="activity-timeline">
      {[...groups].map(([day, entries]) => (
        <div key={day} className="activity-day">
          <ActivityDate day={day} date={entries[0].date} />
          <ul>
            {entries.map(item => {
              const [Icon, title, , category] = activityStyle(item.type);
              const description = item.description === title ? '' : item.description;
              const detail = [description, item.details].filter(Boolean).join(' · ');
              return (
                <li key={item.id} className="activity-entry">
                  <span className="activity-entry-icon" data-category={category} aria-hidden="true"><Icon size={18} /></span>
                  <div className="activity-entry-text">
                    <h4>{title}</h4>
                    {detail && <p>{detail}</p>}
                  </div>
                  {category !== 'other' && <span className="activity-entry-category">{activityCategories[category]}</span>}
                  {item.date && <time dateTime={item.date.toISOString()}>{timeFormat.format(item.date)}</time>}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

function ActivityHistory({
  userId, authLoading, externalActivities,
}: { userId?: string; authLoading: boolean; externalActivities?: Activity[] }) {
  const inputId = useId();
  const searchInput = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [request, setRequest] = useState<ActivityRequest>({});
  const [response, setResponse] = useState<ActivityResponse>();
  const pending = authLoading || (!!userId && response?.request !== request);
  const failed = !pending && response?.failed;

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    fetchActivityBatch(userId, 12, request.cursor)
      .then(({ items, nextCursor }) => {
        if (cancelled) return;
        setResponse(previous => {
          const history = request.cursor ? previous?.items ?? [] : [];
          const existing = new Set(history.map(item => item.id));
          return { request, items: [...history, ...items.filter(item => !existing.has(item.id))], nextCursor };
        });
      })
      .catch(() => {
        if (!cancelled) setResponse(previous => ({
          request,
          items: previous?.items ?? [],
          nextCursor: previous?.nextCursor,
          failed: true,
        }));
      });
    return () => { cancelled = true; };
  }, [userId, request]);

  const allItems = sortActivity([...(externalActivities ?? []), ...(response?.items ?? [])]);
  const term = search.trim().toLowerCase();
  const filtered = filter !== 'all' || term.length > 0;
  const items = allItems.filter(item => {
    const [, title, , category] = activityStyle(item.type);
    return (filter === 'all' || category === filter) &&
      [title, item.description, item.details, activityCategories[category]].some(value =>
        value?.toLowerCase().includes(term)
      );
  });
  const entryCount = `${items.length} ${items.length === 1 ? 'event' : 'events'}`;
  const hasOlder = !!response?.nextCursor;
  const showOther = allItems.some(item => activityStyle(item.type)[3] === 'other');
  const resultLabel = filtered
    ? `${entryCount} found in ${allItems.length} ${hasOlder ? 'loaded events' : 'events'}`
    : hasOlder ? `${entryCount} loaded` : entryCount;

  function clearFilters() {
    setFilter('all');
    setSearch('');
  }

  return (
    <div className="activity-page">
      <aside className="activity-controls" aria-label="Search and filter activity">
        <div className="activity-finder">
          <label className="activity-search-label" htmlFor={inputId}>Find an event</label>
          <div className="activity-search">
            <Search size={19} aria-hidden="true" />
            <input id={inputId} ref={searchInput} type="search" value={search} onChange={event => setSearch(event.target.value)}
              placeholder="Search activity" aria-describedby={hasOlder ? inputId + '-hint' : undefined} />
            {search && <button type="button" aria-label="Clear search" onClick={() => {
              setSearch('');
              searchInput.current?.focus();
            }}><X size={17} /></button>}
          </div>
        </div>
        <div className="activity-filters" role="group" aria-label="Filter activity by category">
          {filters.filter(option => option.id !== 'other' || showOther).map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>
              <Icon size={17} aria-hidden="true" /> {label}
            </button>
          ))}
        </div>
      </aside>

      <section className="activity-panel" aria-labelledby={inputId + '-timeline'}>
        <div className="activity-toolbar">
          <div>
            <h2 id={inputId + '-timeline'}>Timeline</h2>
            <p id={inputId + '-hint'} role="status">{pending ? 'Loading activity…' : resultLabel}</p>
          </div>
          {items.some(item => item.date) && <span className="activity-zone">Times in SAST</span>}
        </div>

        {items.length > 0 && <ActivityTimeline items={items} />}
        {pending && allItems.length === 0 && (
          <div className="activity-loading motion-safe:animate-pulse" aria-hidden="true">
            {[0, 1, 2].map(index => <div key={index}><span /><span /></div>)}
          </div>
        )}
        {!pending && !failed && items.length === 0 && (
          <div className="activity-empty">
            {filtered ? <Search size={24} aria-hidden="true" /> : <History size={25} aria-hidden="true" />}
            <h2>{filtered ? 'No matching activity' : 'No activity yet'}</h2>
            <p>{filtered && hasOlder ? 'Load older events to look further back.'
              : filtered ? 'Try a different search or category.'
              : 'Account events will appear here as they are recorded.'}</p>
            {filtered && <button type="button" className="portal-link" onClick={clearFilters}>Clear filters</button>}
          </div>
        )}
        {failed && (
          <div className="activity-error" role="alert">
            <span>{request.cursor ? 'Older activity couldn’t load.' : 'Activity couldn’t load.'}</span>
            <button type="button" className="portal-link" onClick={() => setRequest({ cursor: request.cursor })}>Retry</button>
          </div>
        )}
        {!failed && hasOlder && (
          <div className="activity-footer">
            <button type="button" className="activity-load" disabled={pending} onClick={() => {
              setRequest({ cursor: response?.nextCursor });
            }}>
              <ArrowDown size={16} /> {pending ? 'Loading…' : 'Load older activity'}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

export default function ActivityPage({ externalActivities }: { externalActivities?: Activity[] }) {
  const { currentUser, loading } = useAuth();
  return <ActivityHistory key={currentUser?.uid} userId={currentUser?.uid} authLoading={loading}
    externalActivities={externalActivities} />;
}
