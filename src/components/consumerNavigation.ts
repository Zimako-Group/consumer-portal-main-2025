import {
  CalendarDays, CreditCard, FileText, Gauge, HandHeart, HelpCircle, History,
  LayoutGrid, MessageSquare, Settings, UserRound,
} from 'lucide-react';

export const pages = {
  dashboard: { label: 'Dashboard', icon: LayoutGrid },
  account: { label: 'My account', icon: UserRound },
  statements: { label: 'Statements', icon: FileText },
  payment: { label: 'Payments', icon: CreditCard },
  readings: { label: 'Meter readings', icon: Gauge },
  query: { label: 'Queries', icon: MessageSquare },
  activities: { label: 'Activity', icon: History },
  help: { label: 'Help & support', icon: HelpCircle },
  settings: { label: 'Settings', icon: Settings },
  changelog: { label: 'What’s new', icon: History },
};
export type Page = keyof typeof pages;
export type Destination = Page | 'submit' | 'arrangement' | 'indigent';
export type Navigate = (page: Destination) => void;

export function resolvePage(tab: string | null): Page {
  if (tab === 'payments') return 'payment';
  return tab && Object.prototype.hasOwnProperty.call(pages, tab) ? tab as Page : 'dashboard';
}

export const groups: { title: string; items: Page[] }[] = [
  { title: 'Overview', items: ['dashboard', 'account', 'activities'] },
  { title: 'Services', items: ['statements', 'payment', 'readings', 'query'] },
  { title: 'Preferences', items: ['settings', 'help'] },
];

export const actions = [
  { id: 'submit', label: 'Submit reading', icon: Gauge, color: 'azure' },
  { id: 'arrangement', label: 'Payment plan', icon: CalendarDays, color: 'violet' },
  { id: 'query', label: 'Log a query', icon: MessageSquare, color: 'teal' },
  { id: 'indigent', label: 'Apply for indigent', icon: HandHeart, color: 'amber' },
] as const;

export const dock = [
  ['dashboard', 'Home'], ['statements', 'Statements'], ['payment', 'Pay'], ['readings', 'Meters'],
] as const;

export interface NavProps {
  current: Page;
  navigate: Navigate;
  onLogout: () => void;
}
