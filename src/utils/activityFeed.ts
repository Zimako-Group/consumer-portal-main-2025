import { collection, getDocs, limit, orderBy, query, startAfter, where, type QueryDocumentSnapshot } from 'firebase/firestore';
import {
  Clock3, CreditCard, FileText, Gauge, History, LogIn, LogOut, Mail, MessageSquare, Settings, UserRound,
  type LucideIcon,
} from 'lucide-react';
import { db } from '../firebaseConfig';
import { currency, portalDate } from './portalFormat';

export const activityCategories = {
  account: 'Account',
  billing: 'Billing',
  readings: 'Meter readings',
  queries: 'Queries',
  other: 'Other',
} as const;

type Category = keyof typeof activityCategories;
type ActivityStyle = [icon: LucideIcon, title: string, color: string, category: Category];

const eventStyles: Record<string, ActivityStyle> = {
  login: [LogIn, 'Signed in', 'azure', 'account'],
  logout: [LogOut, 'Signed out', 'slate', 'account'],
  signup: [UserRound, 'Account created', 'teal', 'account'],
  session: [Clock3, 'Session ended', 'slate', 'account'],
  password_reset_request: [UserRound, 'Password reset requested', 'azure', 'account'],
  account_management: [UserRound, 'Account updated', 'azure', 'account'],
  payment: [CreditCard, 'Payment', 'teal', 'billing'],
  payment_arrangement: [CreditCard, 'Payment arrangement', 'teal', 'billing'],
  payment_arrangement_created: [CreditCard, 'Payment arrangement created', 'teal', 'billing'],
  payment_reminder: [CreditCard, 'Payment reminder', 'amber', 'billing'],
  meter_reading: [Gauge, 'Meter reading', 'azure', 'readings'],
  statement: [FileText, 'Statement', 'violet', 'billing'],
  statement_download: [FileText, 'Statement downloaded', 'violet', 'billing'],
  query: [MessageSquare, 'Query', 'teal', 'queries'],
  query_submission: [MessageSquare, 'Query submitted', 'teal', 'queries'],
  query_update: [MessageSquare, 'Query updated', 'teal', 'queries'],
  communication_log: [Mail, 'Account communication', 'amber', 'account'],
  communication_preference: [Mail, 'Communication preferences', 'amber', 'account'],
  communication_update: [Mail, 'Communication preferences updated', 'amber', 'account'],
  preferences: [Settings, 'Preferences updated', 'amber', 'account'],
};

export interface Activity {
  id: string;
  type: string;
  description?: string;
  date: Date | null;
  details?: string;
}

export function activityStyle(type: string): ActivityStyle {
  const key = type.trim().toLowerCase().replace(/[\s-]+/g, '_');
  return Object.prototype.hasOwnProperty.call(eventStyles, key)
    ? eventStyles[key]
    : [History, key.replace(/_/g, ' ').replace(/^./, first => first.toUpperCase()) || 'Account activity', 'slate', 'other'];
}

function readActivity(snapshot: QueryDocumentSnapshot): Activity {
  const data = snapshot.data();
  const meta = data.metadata || {};
  const description = typeof data.description === 'string' ? data.description.trim() : undefined;
  const details = [
    typeof meta.amount === 'number' && Number.isFinite(meta.amount) && currency(meta.amount),
    meta.meterNumber && `Meter ${meta.meterNumber}`,
    meta.queryType,
    meta.statementMonth,
  ].filter(Boolean).filter(detail => !description?.toLowerCase().includes(String(detail).toLowerCase())).join(' · ');
  return {
    id: snapshot.id,
    type: String(data.type || data.action || ''),
    description,
    date: portalDate(data.timestamp) ?? portalDate(meta.timestamp),
    details,
  };
}

export interface ActivityBatch {
  items: Activity[];
  nextCursor?: QueryDocumentSnapshot;
}

export async function fetchActivityBatch(
  userId: string, pageSize: number, cursor?: QueryDocumentSnapshot, checkForMore = true
): Promise<ActivityBatch> {
  if (!db) throw new Error('Activity store unavailable');
  const page = query(
    collection(db, 'userActivities'),
    where('userId', '==', userId),
    orderBy('timestamp', 'desc'),
    ...(cursor ? [startAfter(cursor)] : []),
    limit(pageSize + (checkForMore ? 1 : 0))
  );
  const { docs } = await getDocs(page);
  return {
    items: docs.slice(0, pageSize).map(readActivity),
    nextCursor: docs.length > pageSize ? docs[pageSize - 1] : undefined,
  };
}

export function sortActivity(items: readonly Activity[]) {
  // Legacy records may have timestamps stored as strings, which Firestore sorts separately.
  return [...items].sort((a, b) => (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0));
}
