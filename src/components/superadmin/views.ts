import {
  Activity, BarChart3, BellRing, FileText, History, LayoutDashboard, Mail, MessageSquare,
  MessagesSquare, Send, UserCog, UserPlus, type LucideIcon,
} from 'lucide-react';

export type View =
  | 'dashboard' | 'changelog' | 'reports' | 'customerdashboard' | 'queries' | 'createAdmin'
  | 'payment-reminder' | 'meter-readings' | 'whatsapp-dashboard' | 'bulk-sms-dashboard'
  | 'bulk-email-dashboard' | 'login-analytics';

export interface ViewMeta {
  label: string;
  hint: string;
  icon: LucideIcon;
}

export const views: Record<View, ViewMeta> = {
  dashboard: { label: 'Command center', hint: 'Live overview of the portal', icon: LayoutDashboard },
  reports: { label: 'Reports', hint: 'Uploads, aged analysis and financial reports', icon: FileText },
  'login-analytics': { label: 'Login analytics', hint: 'Who signs in, and when', icon: BarChart3 },
  queries: { label: 'Queries', hint: 'Customer query pipeline', icon: MessagesSquare },
  'meter-readings': { label: 'Meter readings', hint: 'Submitted and imported readings', icon: Activity },
  'payment-reminder': { label: 'Payment reminders', hint: 'Schedule and send reminders', icon: BellRing },
  'whatsapp-dashboard': { label: 'WhatsApp', hint: 'Conversations and templates', icon: MessageSquare },
  'bulk-sms-dashboard': { label: 'Bulk SMS', hint: 'Send SMS campaigns', icon: Send },
  'bulk-email-dashboard': { label: 'Bulk email', hint: 'Send email campaigns', icon: Mail },
  createAdmin: { label: 'Add users', hint: 'Create admin and staff accounts', icon: UserPlus },
  customerdashboard: { label: 'Manage users', hint: 'Customer and staff accounts', icon: UserCog },
  changelog: { label: 'Changelog', hint: 'What changed in the portal', icon: History },
};

export const modKey = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl ';

export const navGroups: { title: string; items: View[] }[] = [
  { title: 'Overview', items: ['dashboard', 'reports', 'login-analytics'] },
  { title: 'Operations', items: ['queries', 'meter-readings', 'payment-reminder'] },
  { title: 'Communications', items: ['whatsapp-dashboard', 'bulk-sms-dashboard', 'bulk-email-dashboard'] },
  { title: 'Administration', items: ['createAdmin', 'customerdashboard', 'changelog'] },
];
