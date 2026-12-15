import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { format } from 'date-fns';
import { Bell, Eye, EyeOff, LogOut, Menu, Moon, Palette, RefreshCw, Search, Sparkles, Sun } from 'lucide-react';
import toast from 'react-hot-toast';
import ChangeLog from './ChangeLog';
import CustomerDashboard from './CustomerDashboard';
import QueryManagement from './QueryManagement';
import CreateAdminUser from './CreateAdminUser';
import SuperPaymentReminder from './SuperPaymentReminder';
import ZimakoAIChatBot from './ZimakoAIChatBot';
import UserLoginAnalytics from './analytics/UserLoginAnalytics';
import AdminMeterReadings from './AdminMeterReadings';
import WhatsAppDashboard from './WhatsAppDashboard';
import BulkSMSDashboard from './BulkSMSDashboard';
import BulkEmailDashboard from './BulkEmailDashboard';
import ReportsLayout from './ReportsLayout';
import CommandRail from './superadmin/CommandRail';
import CommandCenter from './superadmin/CommandCenter';
import CommandPalette, { type Command } from './superadmin/CommandPalette';
import { useCommandCenterData } from './superadmin/useCommandCenterData';
import { modKey, navGroups, views, type View } from './superadmin/views';
import { useTheme } from '../contexts/ThemeContext';
import { useAuth } from '../contexts/AuthContext';
import SessionManager from '../utils/sessionManager';
import { trackUserActivity } from '../utils/activityTracker';
import { getGreeting, getSASTHour } from '../utils/timeUtils';
import '../styles/dashboard.css';
import '../styles/superAdmin.css';

function displayName(userData: Record<string, unknown> | null, email?: string | null) {
  const stored = userData?.fullName || userData?.name;
  if (typeof stored === 'string' && stored.trim()) return stored.trim();
  const local = email?.split('@')[0];
  if (!local) return 'Super Admin';
  return local.split(/[._-]+/).filter(Boolean).map(part => part[0].toUpperCase() + part.slice(1)).join(' ');
}

/** South African time, regardless of where the browser is. */
function sastNow() {
  const now = new Date();
  return new Date(now.getTime() + (now.getTimezoneOffset() + 120) * 60_000);
}

export default function SuperAdminDashboard({ onLogout }: { onLogout: () => void }) {
  const { isDarkMode, toggleTheme, themeColor, setThemeColor } = useTheme();
  const { currentUser, userData } = useAuth();
  const sessionManagerRef = useRef<SessionManager | null>(null);

  const [currentView, setCurrentView] = useState<View>('dashboard');
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('superAdminRail') === 'collapsed');
  const [hidden, setHidden] = useState(() => sessionStorage.getItem('hideAmounts') === 'true');
  const [clock, setClock] = useState(sastNow);
  const data = useCommandCenterData();

  const name = displayName(userData, currentUser?.email);
  const firstName = name.split(' ')[0];
  const initials = name.split(' ').map(part => part[0]).slice(0, 2).join('').toUpperCase();
  const openQueries = data.pipeline.data ? data.pipeline.data.open + data.pipeline.data.active : 0;

  const navigate = useCallback((view: View) => {
    setCurrentView(view);
    setMobileNav(false);
  }, []);

  const toggleCollapsed = () => setCollapsed(value => {
    localStorage.setItem('superAdminRail', value ? 'expanded' : 'collapsed');
    return !value;
  });

  const toggleHidden = useCallback(() => setHidden(value => {
    sessionStorage.setItem('hideAmounts', String(!value));
    return !value;
  }), []);

  useEffect(() => {
    const timer = setInterval(() => setClock(sastNow()), 15_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen(open => !open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Session timeout: sign out after 5 minutes of inactivity.
  useEffect(() => {
    sessionManagerRef.current = new SessionManager(handleSessionTimeout, 5 * 60 * 1000);
    sessionManagerRef.current.startMonitoring();
    return () => sessionManagerRef.current?.stopMonitoring();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLogout = async (): Promise<boolean> => {
    try {
      sessionManagerRef.current?.stopMonitoring();
      await onLogout();
      return true;
    } catch (error) {
      console.error('Error during logout:', error);
      return false;
    }
  };

  const handleSessionTimeout = async () => {
    if (currentUser?.uid) {
      try {
        await trackUserActivity(currentUser.uid, 'session', 'SuperAdminDashboard', {
          action: 'timeout',
          reason: 'inactivity',
          duration: '5 minutes',
          userRole: 'superadmin',
        });
      } catch (error) {
        console.error('Error tracking session timeout:', error);
      }
    }
    toast.error('Your session has expired due to inactivity. You will be logged out.');
    setTimeout(() => { void handleLogout(); }, 1500);
  };

  const commands = useMemo<Command[]>(() => [
    ...navGroups.flatMap(group => group.items.map(id => ({
      id, label: views[id].label, hint: views[id].hint, group: group.title, icon: views[id].icon,
      run: () => navigate(id),
    }))),
    { id: 'assistant', label: 'Ask the assistant', hint: 'Chat with the STCT Group assistant', group: 'Actions', icon: Sparkles, keywords: 'help chat bot ai', run: () => setIsChatOpen(true) },
    { id: 'refresh', label: 'Refresh dashboard data', hint: 'Reload every metric', group: 'Actions', icon: RefreshCw, keywords: 'reload update', run: () => { navigate('dashboard'); data.refresh(); } },
    { id: 'privacy', label: hidden ? 'Show amounts' : 'Hide amounts', hint: 'Mask rand values on screen', group: 'Actions', icon: hidden ? Eye : EyeOff, keywords: 'privacy blur money', run: toggleHidden },
    { id: 'theme', label: isDarkMode ? 'Switch to light mode' : 'Switch to dark mode', group: 'Actions', icon: isDarkMode ? Sun : Moon, keywords: 'theme dark light appearance', run: toggleTheme },
    { id: 'accent', label: `Use ${themeColor === 'orange' ? 'blue' : 'orange'} accent`, hint: 'Accent colour for module pages', group: 'Actions', icon: Palette, keywords: 'colour color theme', run: () => setThemeColor(themeColor === 'orange' ? 'blue' : 'orange') },
    { id: 'signout', label: 'Sign out', group: 'Actions', icon: LogOut, keywords: 'logout log out exit', run: () => { void handleLogout(); } },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [navigate, hidden, isDarkMode, themeColor, toggleHidden, toggleTheme, setThemeColor, data.refresh]);

  const meta = views[currentView];
  const onHome = currentView === 'dashboard';

  const page = (() => {
    switch (currentView) {
      case 'changelog': return <ChangeLog />;
      case 'reports': return <ReportsLayout />;
      case 'customerdashboard': return (
        <CustomerDashboard onLogout={handleLogout} userEmail={currentUser?.email || ''}
          userName={userData?.fullName || ''} accountNumber={userData?.accountNumber || ''} />
      );
      case 'queries': return <QueryManagement />;
      case 'createAdmin': return <CreateAdminUser onClose={() => navigate('dashboard')} />;
      case 'payment-reminder': return <SuperPaymentReminder />;
      case 'meter-readings': return <AdminMeterReadings />;
      case 'whatsapp-dashboard': return <WhatsAppDashboard />;
      case 'bulk-sms-dashboard': return <BulkSMSDashboard />;
      case 'bulk-email-dashboard': return <BulkEmailDashboard />;
      case 'login-analytics': return <UserLoginAnalytics />;
      default: return <CommandCenter data={data} hidden={hidden} dark={isDarkMode} navigate={navigate} />;
    }
  })();

  return (
    <div className={`cc-shell ${collapsed ? 'rail-collapsed' : ''}`}>
      <CommandRail current={currentView} navigate={navigate} collapsed={collapsed} onToggleCollapsed={toggleCollapsed}
        mobileOpen={mobileNav} onCloseMobile={() => setMobileNav(false)} onOpenPalette={() => setPaletteOpen(true)}
        onOpenAssistant={() => setIsChatOpen(true)} onLogout={() => { void handleLogout(); }}
        name={name} initials={initials} badges={{ queries: openQueries }} />

      <div className="cc-main">
        <header className="cc-topbar">
          <button className="cc-icon cc-burger" onClick={() => setMobileNav(true)} aria-label="Open navigation"><Menu size={19} /></button>
          <div className="cc-title">
            {onHome ? (
              <>
                <p>{format(clock, 'EEEE, d MMMM')} · <span className="cc-clock">{format(clock, 'HH:mm')} SAST</span></p>
                <h1>{getGreeting(getSASTHour()).replace(/ (\w)/, (_, c: string) => ' ' + c.toLowerCase())}, <span>{firstName}</span></h1>
              </>
            ) : (
              <>
                <p>
                  <button className="cc-crumb" onClick={() => navigate('dashboard')}>Command center</button>
                  <span aria-hidden> / </span>{meta.hint}
                </p>
                <h1>{meta.label}</h1>
              </>
            )}
          </div>
          <div className="cc-tools">
            <button className="cc-search-pill" onClick={() => setPaletteOpen(true)}>
              <Search size={16} /><span>Search</span><kbd>{modKey}K</kbd>
            </button>
            {onHome && (
              <>
                <button className="cc-icon" onClick={toggleHidden} aria-label={hidden ? 'Show amounts' : 'Hide amounts'} title={hidden ? 'Show amounts' : 'Hide amounts'}>
                  {hidden ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
                <button className="cc-icon cc-optional" onClick={data.refresh} aria-label="Refresh data"
                  title={data.refreshedAt ? `Updated ${format(data.refreshedAt, 'HH:mm:ss')}` : 'Refresh data'}>
                  <RefreshCw size={18} />
                </button>
              </>
            )}
            <button className="cc-icon cc-optional" onClick={toggleTheme} aria-label={isDarkMode ? 'Switch to light mode' : 'Switch to dark mode'}>
              {isDarkMode ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <button className="cc-icon" onClick={() => navigate('queries')}
              aria-label={openQueries ? `${openQueries} queries need attention` : 'Queries'} title="Queries needing attention">
              <Bell size={18} />
              {openQueries > 0 && <span className="cc-dot">{openQueries > 99 ? '99+' : openQueries}</span>}
            </button>
          </div>
        </header>

        <main className={`cc-content ${onHome ? 'is-home' : `is-module view-${currentView}`}`} key={currentView}>
          {page}
        </main>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} commands={commands} />
      <ZimakoAIChatBot isOpen={isChatOpen} onClose={() => setIsChatOpen(false)} userName={name} />
    </div>
  );
}
