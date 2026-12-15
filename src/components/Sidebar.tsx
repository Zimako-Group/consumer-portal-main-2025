import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, ChevronRight, LogOut, Moon, MoreHorizontal, Search, Sun, UserRound, X } from 'lucide-react';
import BrandLogo from './BrandLogo';
import { useTheme } from '../contexts/ThemeContext';
import { pages, actions, groups, dock, type Navigate, type NavProps, type Destination, type Page } from './consumerNavigation';

export function QuickActions({ navigate }: { navigate: Navigate }) {
  return (
    <section aria-labelledby="quick-actions">
      <h2 id="quick-actions" className="portal-heading">Quick actions</h2>
      <div className="portal-actions">
        {actions.map(({ id, icon: Icon, label, color }) => (
          <button className="portal-panel portal-action" key={id} onClick={() => navigate(id)}
            title={id === 'indigent' ? 'Apply for indigent status' : label}>
            <span className={`portal-tile ${color}`}><Icon size={23} /></span>
            <ArrowUpRight className="portal-arrow" size={18} />
            {label}
          </button>
        ))}
      </div>
    </section>
  );
}

function Menu({ current, navigate, onLogout }: NavProps) {
  return (
    <>
      <button className="portal-brand" onClick={() => navigate('dashboard')}>
        <BrandLogo className="h-14" />
        <span>STCT Group<small>Consumer Portal</small></span>
      </button>
      <nav aria-label="User dashboard" className="portal-menu">
        {groups.map(group => (
          <div key={group.title}>
            <h2>{group.title}</h2>
            {group.items.map(id => {
              const { label, icon: Icon } = pages[id];
              const active = current === id || (current === 'changelog' && id === 'help');
              return (
                <button key={id} aria-current={active ? 'page' : undefined} onClick={() => navigate(id)}>
                  <Icon size={19} />{label}
                </button>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="portal-signout">
        <button onClick={onLogout}><LogOut size={18} /> Sign out</button>
      </div>
    </>
  );
}

export default function Sidebar(props: NavProps) {
  const more = useRef<HTMLDialogElement>(null);
  const open = (id: Destination) => {
    more.current?.close();
    props.navigate(id);
  };
  return (
    <>
      <aside className="portal-sidebar"><Menu {...props} /></aside>
      <nav aria-label="Mobile navigation" className="portal-dock">
        {dock.map(([id, label]) => {
          const Icon = pages[id].icon;
          return (
            <button key={id} aria-current={props.current === id ? 'page' : undefined} onClick={() => open(id)}>
              <Icon size={21} />{label}
            </button>
          );
        })}
        <button onClick={() => more.current?.showModal()} aria-haspopup="dialog"
          aria-current={dock.some(([id]) => id === props.current) ? undefined : 'page'}>
          <MoreHorizontal size={21} />More
        </button>
      </nav>
      <dialog className="portal-dialog portal-more" ref={more} aria-label="More options"
        onClick={e => { if (e.target === e.currentTarget) more.current?.close(); }}>
        <div className="relative">
          <button className="portal-icon absolute top-5 right-5" aria-label="Close menu" onClick={() => more.current?.close()}><X size={18} /></button>
          <Menu {...props} navigate={open} />
        </div>
      </dialog>
    </>
  );
}

const destinations = [
  ...groups.flatMap(({ items }) => items.map(id => ({ id, ...pages[id] }))),
  ...actions.map(({ id, icon, label }) => ({
    id, icon, label: id === 'indigent' ? 'Apply for indigent relief' : id === 'arrangement' ? 'Make a payment arrangement' : label,
  })),
];

export function DashboardHeader({ current, name, date, greeting, navigate }: {
  current: Page; name: string; date: string; greeting: string; navigate: Navigate;
}) {
  const { isDarkMode, toggleTheme } = useTheme();
  const [term, setTerm] = useState('');
  const search = useRef<HTMLDialogElement>(null);
  const initials = name.split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();
  const themeLabel = isDarkMode ? 'Light mode' : 'Dark mode';
  const results = destinations.filter(({ label }) => label.toLowerCase().includes(term.trim().toLowerCase()));
  function choose(id: Destination) {
    search.current?.close();
    navigate(id);
  }
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k' && !document.querySelector('dialog[open]')) {
        event.preventDefault();
        search.current?.showModal();
      }
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);

  return (
    <header className="portal-header">
      <div className="min-w-0">
        {current === 'dashboard' ? (
          <>
            <p className="portal-date">{date}</p>
            <div className="portal-compact-brand"><BrandLogo className="h-10" />STCT Group</div>
          </>
        ) : (
          <button className="portal-back" onClick={() => navigate('dashboard')}>Dashboard <ChevronRight size={14} /></button>
        )}
        <h1>{current === 'dashboard' ? greeting : pages[current].label}</h1>
      </div>
      <div className="portal-tools">
        <button className="portal-icon" title="Search dashboard (⌘/Ctrl K)" aria-label="Search dashboard"
          onClick={() => search.current?.showModal()}><Search size={19} /></button>
        <button className="portal-icon" title={themeLabel} aria-label={themeLabel} onClick={toggleTheme}>
          {isDarkMode ? <Sun size={19} /> : <Moon size={19} />}
        </button>
        <button className="portal-avatar" title={name} aria-label="Open my account" onClick={() => navigate('account')}>
          {initials || <UserRound size={19} />}
        </button>
      </div>
      <dialog ref={search} className="portal-dialog portal-search" aria-label="Search dashboard"
        onClose={() => setTerm('')} onClick={e => { if (e.target === e.currentTarget) search.current?.close(); }}>
        <div className="flex items-center gap-3 px-5 py-3">
          <Search size={20} />
          <input type="search" aria-label="Find an action" placeholder="Find a page or action" value={term}
            onChange={e => setTerm(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && results.length) choose(results[0].id); }} />
          <button className="portal-icon" aria-label="Close search" onClick={() => search.current?.close()}><X size={17} /></button>
        </div>
        <div className="portal-results">
          {results.map(({ id, icon: Icon, label }) => (
            <button key={label} onClick={() => choose(id)}><Icon size={18} />{label}<ChevronRight className="ml-auto" size={16} /></button>
          ))}
          {!results.length && <p className="p-5 text-center">No matching pages or actions</p>}
        </div>
      </dialog>
    </header>
  );
}
