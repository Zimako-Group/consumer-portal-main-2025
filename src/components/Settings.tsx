import { useId, useState } from 'react';
import { Mail, MessageCircle, Phone } from 'lucide-react';
import toast from 'react-hot-toast';
import { useTheme } from '../contexts/ThemeContext';
import type { CommunicationPreferences } from '../types';

export interface PreferencesProps {
  preferences: CommunicationPreferences;
  onSave: (newPreferences: CommunicationPreferences) => Promise<void>;
}

const channels = [
  { id: 'email', label: 'Email', icon: Mail, type: 'email' },
  { id: 'sms', label: 'SMS', icon: Phone, type: 'tel' },
  { id: 'whatsapp', label: 'WhatsApp', icon: MessageCircle, type: 'tel' },
] as const;

function Switch({ label, checked, toggle }: {label: string; checked: boolean; toggle: () => void}) {
  return <button type="button" className="portal-switch" role="switch" aria-label={label} aria-checked={checked} onClick={toggle} />;
}

export function NotificationPreferences({ preferences, onSave }: PreferencesProps) {
  const inputPrefix = useId();
  const [draft, setDraft] = useState(preferences);
  const [saving, setSaving] = useState(false);
  const changed = channels.some(({ id }) =>
    draft[id].enabled !== preferences[id].enabled || draft[id].value !== preferences[id].value
  );
  return (
    <form className="portal-panel portal-box portal-notifications" onSubmit={async event => {
      event.preventDefault();
      if (!changed || saving) return;
      setSaving(true);
      try {
        await onSave(draft);
        toast.success('Notification preferences saved');
      } catch {
        toast.error('Could not save your preferences. Please try again.');
      } finally {
        setSaving(false);
      }
    }}>
      <h2 className="portal-heading mb-3">Notifications</h2>
      <fieldset disabled={saving}>
        <div className="portal-notification-channels">
          {channels.map(({ id, label, icon: Icon, type }) => (
            <div className="portal-channel" key={id}>
              <div className="portal-notification-row">
                <span className="portal-notification-icon" data-channel={id}><Icon size={18} /></span>
                <div className="portal-notification-label">
                  <span>{label}</span>
                  <small>{draft[id].enabled ? 'On' : 'Off'}</small>
                </div>
                <Switch label={label} checked={draft[id].enabled} toggle={() => setDraft(prev => ({
                  ...prev, [id]: { ...prev[id], enabled: !prev[id].enabled },
                }))} />
              </div>
              {draft[id].enabled && (
                <div className="portal-notification-input">
                  <label htmlFor={inputPrefix + id}>{type === 'email' ? 'Email address' : label + ' phone number'}</label>
                  <input id={inputPrefix + id} type={type} value={draft[id].value}
                    autoComplete={type} placeholder={type === 'email' ? 'name@example.com' : '+27'}
                    onChange={e => setDraft(prev => ({ ...prev, [id]: { ...prev[id], value: e.target.value } }))} />
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="portal-notification-footer">
          {changed && <button type="button" className="portal-link" onClick={() => setDraft(preferences)}>Discard changes</button>}
          <button type="submit" className="portal-primary" disabled={!changed || saving}>
            {saving ? 'Saving…' : 'Save preferences'}
          </button>
        </div>
      </fieldset>
    </form>
  );
}

export default function Settings(props: PreferencesProps) {
  const { isDarkMode, toggleTheme, themeColor, setThemeColor } = useTheme();
  return (
    <div className="grid md:grid-cols-2 gap-5 items-start">
      <section className="portal-panel portal-box">
        <h2 className="portal-heading mb-3">Appearance</h2>
        <div className="portal-channel flex items-center justify-between">
          Dark mode <Switch checked={isDarkMode} toggle={toggleTheme} label="Dark mode" />
        </div>
        <div className="portal-channel flex items-center justify-between gap-3 flex-wrap">
          <label htmlFor="theme-color">Accent colour</label>
          <select id="theme-color" className="py-2 px-3" value={themeColor}
            onChange={e => setThemeColor(e.target.value === 'blue' ? 'blue' : 'orange')}>
            <option value="orange">Orange</option>
            <option value="blue">Blue</option>
          </select>
        </div>
      </section>
      <NotificationPreferences {...props} />
    </div>
  );
}
