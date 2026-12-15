import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { CornerDownLeft, Search, type LucideIcon } from 'lucide-react';
import { modKey } from './views';

export interface Command {
  id: string;
  label: string;
  hint?: string;
  group: string;
  icon: LucideIcon;
  keywords?: string;
  run: () => void;
}

/** Ranks prefix matches above word matches above loose subsequence matches. */
function score(command: Command, term: string) {
  if (!term) return 1;
  const label = command.label.toLowerCase();
  const haystack = `${label} ${command.hint ?? ''} ${command.keywords ?? ''} ${command.group}`.toLowerCase();
  if (label.startsWith(term)) return 4;
  if (label.split(/\s+/).some(word => word.startsWith(term))) return 3;
  if (haystack.includes(term)) return 2;
  let at = 0;
  for (const char of term) {
    at = label.indexOf(char, at) + 1;
    if (!at) return 0;
  }
  return 1;
}

export default function CommandPalette({ open, onClose, commands }: {
  open: boolean; onClose: () => void; commands: Command[];
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [term, setTerm] = useState('');
  const [cursor, setCursor] = useState(0);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) {
      setTerm('');
      setCursor(0);
      element.showModal();
      requestAnimationFrame(() => input.current?.focus());
    } else if (!open && element.open) {
      element.close();
    }
  }, [open]);

  const results = useMemo(() => {
    const needle = term.trim().toLowerCase();
    return commands
      .map((command, order) => ({ command, rank: score(command, needle), order }))
      .filter(entry => entry.rank > 0)
      .sort((a, b) => (needle ? b.rank - a.rank : 0) || a.order - b.order)
      .map(entry => entry.command);
  }, [commands, term]);

  useEffect(() => setCursor(0), [term]);
  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [cursor]);

  const run = (command?: Command) => {
    if (!command) return;
    onClose();
    command.run();
  };

  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setCursor(c => (results.length ? (c + 1) % results.length : 0));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setCursor(c => (results.length ? (c - 1 + results.length) % results.length : 0));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      run(results[cursor]);
    }
  };

  let lastGroup = '';
  return (
    <dialog ref={dialog} className="cc-palette" aria-label="Command palette" onClose={onClose}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="cc-palette-box" onKeyDown={onKey}>
        <label className="cc-palette-search">
          <Search size={18} />
          <input ref={input} value={term} onChange={e => setTerm(e.target.value)} placeholder="Jump to a page or run a command…"
            role="combobox" aria-expanded aria-controls="cc-palette-list"
            aria-activedescendant={results[cursor] ? `cc-cmd-${results[cursor].id}` : undefined} />
          <kbd>Esc</kbd>
        </label>
        <ul id="cc-palette-list" ref={list} role="listbox" className="cc-palette-list">
          {results.length === 0 && <li className="cc-palette-empty">Nothing matches “{term}”.</li>}
          {results.map((command, index) => {
            const heading = !term && command.group !== lastGroup ? command.group : null;
            lastGroup = command.group;
            const Icon = command.icon;
            return (
              <li key={command.id} role="presentation">
                {heading && <div className="cc-palette-group">{heading}</div>}
                <div id={`cc-cmd-${command.id}`} role="option" aria-selected={index === cursor}
                  className="cc-palette-item" onMouseMove={() => setCursor(index)} onClick={() => run(command)}>
                  <span className="cc-palette-icon"><Icon size={17} /></span>
                  <span className="cc-palette-text">
                    {command.label}
                    {command.hint && <small>{command.hint}</small>}
                  </span>
                  {index === cursor && <CornerDownLeft size={15} className="cc-palette-enter" />}
                </div>
              </li>
            );
          })}
        </ul>
        <footer className="cc-palette-foot">
          <span><kbd>↑</kbd><kbd>↓</kbd> to move</span>
          <span><kbd>↵</kbd> to open</span>
          <span><kbd>{modKey.trim()}</kbd><kbd>K</kbd> anywhere</span>
        </footer>
      </div>
    </dialog>
  );
}
