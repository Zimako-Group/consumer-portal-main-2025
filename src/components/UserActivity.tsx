import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { History } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { activityStyle, fetchActivityBatch, sortActivity, type Activity } from '../utils/activityFeed';

interface ActivityProps {
  itemLimit?: number;
  externalActivities?: Activity[];
}

function ActivityItem({ activity }: { activity: Activity }) {
  const [Icon, label, color] = activityStyle(activity.type);
  const { description, date, details } = activity;
  return (
    <li className="portal-event">
      <span className={`portal-event-icon ${color}`}><Icon size={18} /></span>
      <div className="min-w-0">
        <strong>{description || label}</strong>
        {details && <p>{details}</p>}
        <p>{date ? format(date, 'd MMM yyyy') : 'Date unavailable'}</p>
      </div>
      {date && <time dateTime={date.toISOString()}>{format(date, 'HH:mm')}</time>}
    </li>
  );
}

export default function UserActivity({ itemLimit = 3, externalActivities }: ActivityProps) {
  const { currentUser, loading: authLoading } = useAuth();
  const userId = currentUser?.uid;
  const [result, setResult] = useState<{ userId: string; attempt: number; items: Activity[]; failed?: boolean }>();
  const [attempt, setAttempt] = useState(0);
  const response = result?.userId === userId && result?.attempt === attempt ? result : undefined;

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    fetchActivityBatch(userId, itemLimit, undefined, false)
      .then(({ items }) => {
        if (!cancelled) setResult({ userId, attempt, items });
      })
      .catch(() => {
        if (!cancelled) setResult({ userId, attempt, items: [], failed: true });
      });
    return () => { cancelled = true; };
  }, [userId, itemLimit, attempt]);

  if (authLoading || (userId && !response)) return (
    <div aria-label="Loading activity" role="status" className="space-y-3 py-5 motion-safe:animate-pulse">
      {Array.from({ length: itemLimit }, (_, i) => <div key={i} className="h-12 rounded-xl bg-gray-400/10" />)}
    </div>
  );

  const items = sortActivity([...(externalActivities ?? []), ...(response?.items ?? [])]).slice(0, itemLimit);
  return (
    <>
      {items.length > 0 && (
        <ul className="portal-events">{items.map(item => <ActivityItem key={item.id} activity={item} />)}</ul>
      )}
      {response?.failed ? (
        <div className="portal-empty" role="alert">
          Activity is unavailable. <button className="portal-link" onClick={() => setAttempt(attempt + 1)}>Retry</button>
        </div>
      ) : items.length === 0 && (
        <div className="portal-empty"><History className="mx-auto mb-3" />No activity to show yet</div>
      )}
    </>
  );
}
