import { LogOut, PanelLeftClose, PanelLeftOpen, Search, Sparkles, X } from 'lucide-react';
import BrandLogo from '../BrandLogo';
import { modKey, navGroups, views, type View } from './views';

interface RailProps {
  current: View;
  navigate: (view: View) => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onOpenPalette: () => void;
  onOpenAssistant: () => void;
  onLogout: () => void;
  name: string;
  initials: string;
  badges: Partial<Record<View, number>>;
}

export default function CommandRail({
  current, navigate, collapsed, onToggleCollapsed, mobileOpen, onCloseMobile, onOpenPalette,
  onOpenAssistant, onLogout, name, initials, badges,
}: RailProps) {
  return (
    <>
      <div className={`cc-scrim ${mobileOpen ? 'is-open' : ''}`} onClick={onCloseMobile} aria-hidden />
      <aside className={`cc-rail ${collapsed ? 'is-collapsed' : ''} ${mobileOpen ? 'is-open' : ''}`} aria-label="Super admin navigation">
        <div className="cc-rail-brand">
          <button className="cc-brand" onClick={() => navigate('dashboard')} title="Command center">
            <BrandLogo className="h-11" />
            <span>STCT Group<small>Super Admin</small></span>
          </button>
          <button className="cc-rail-close" onClick={onCloseMobile} aria-label="Close navigation"><X size={18} /></button>
        </div>

        <button className="cc-rail-search" onClick={onOpenPalette} title="Search (Ctrl K)">
          <Search size={16} />
          <span>Search or jump to…</span>
          <kbd>{modKey}K</kbd>
        </button>

        <nav className="cc-rail-nav">
          {navGroups.map(group => (
            <div key={group.title} className="cc-rail-group">
              <h2>{group.title}</h2>
              {group.items.map(id => {
                const { label, icon: Icon } = views[id];
                const badge = badges[id];
                return (
                  <button key={id} aria-current={current === id ? 'page' : undefined}
                    onClick={() => navigate(id)} title={collapsed ? label : undefined}>
                    <Icon size={18} />
                    <span className="cc-rail-label">{label}</span>
                    {badge ? <span className="cc-rail-badge" aria-label={`${badge} open`}>{badge > 99 ? '99+' : badge}</span> : null}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <button className="cc-assistant" onClick={onOpenAssistant} title="Ask the STCT assistant">
          <span className="cc-assistant-glyph"><Sparkles size={16} /></span>
          <span className="cc-rail-label">
            Ask the assistant
            <small>Answers about the portal</small>
          </span>
        </button>

        <div className="cc-rail-foot">
          <div className="cc-me" title={name}>
            <span className="cc-avatar">{initials}</span>
            <span className="cc-rail-label">{name}<small>Super Admin</small></span>
          </div>
          <button className="cc-rail-icon" onClick={onLogout} title="Sign out" aria-label="Sign out"><LogOut size={17} /></button>
        </div>

        <button className="cc-rail-collapse" onClick={onToggleCollapsed}
          aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}>
          {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
        </button>
      </aside>
    </>
  );
}
