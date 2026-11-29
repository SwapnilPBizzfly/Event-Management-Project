import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BellRing, LockKeyhole } from 'lucide-react';
import { SettingsSection } from './SettingsSection';
import { ToggleSwitch } from './SettingsFields';
import { participantAccountService } from '../../services/participantAccountService';
import { useToast } from '../../context/ToastContext';

const CATEGORIES = [
  { id: 'events', label: 'Event updates', description: 'Schedule, venue and event information changes.' },
  { id: 'tickets', label: 'Tickets & registrations', description: 'Registration confirmations and ticket updates.' },
  { id: 'payments', label: 'Payments & refunds', description: 'Receipts, failed payments and refund statuses.' },
  { id: 'account', label: 'Account activity', description: 'Profile changes and account-level notices.' },
  { id: 'reminders', label: 'Reminders', description: 'Upcoming events and action reminders.' },
  { id: 'promotions', label: 'Promotions & recommendations', description: 'Occasional product news and event suggestions.' },
  { id: 'transactional', label: 'Transactional notices', description: 'Required receipts and service messages.' },
  { id: 'security', label: 'Security notices', description: 'Sign-ins, password changes and security alerts.' },
];

export function NotificationSettings({ service = participantAccountService }) {
  const notify = useToast();
  const [categories, setCategories] = useState(null);
  const [saved, setSaved] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      const next = await service.getNotificationPreferences();
      setCategories(next);
      setSaved(next);
    } catch (requestError) {
      setError(requestError.message);
    }
  }, [service]);

  useEffect(() => { load().catch(() => {}); }, [load]);

  const dirty = useMemo(() => {
    if (!categories || !saved) return false;
    return CATEGORIES.some(({ id }) => (
      categories[id]?.email !== saved[id]?.email || categories[id]?.inApp !== saved[id]?.inApp
    ));
  }, [categories, saved]);

  function toggle(id, channel) {
    setCategories((current) => ({
      ...current,
      [id]: { ...current[id], [channel]: !current[id][channel] },
    }));
  }

  async function save() {
    setBusy(true);
    setError('');
    try {
      const patch = Object.fromEntries(CATEGORIES
        .filter(({ id }) => !categories[id]?.mandatory)
        .map(({ id }) => [id, { email: Boolean(categories[id]?.email), inApp: Boolean(categories[id]?.inApp) }]));
      const updated = await service.updateNotificationPreferences(patch);
      setCategories(updated);
      setSaved(updated);
      notify('Notification preferences saved.');
    } catch (requestError) {
      setError(requestError.message);
      notify(requestError.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return <SettingsSection
    title="Notifications"
    description="Choose how Eventora reaches you for each kind of update."
    icon={BellRing}
    onSave={save}
    onCancel={() => setSaved(categories)}
    dirty={dirty}
    busy={busy}
    footerNote="Transactional and security notices are mandatory for account safety and cannot be switched off."
  >
    {error && <div className="notice notice-error" role="alert">{error}</div>}
    {!categories ? <div className="settings-inline-note">Loading notification preferences…</div> : <div className="notification-matrix">
      <div className="notification-matrix-head" aria-hidden="true">
        <span>Notification type</span><span>Email</span><span>In-app</span>
      </div>
      {CATEGORIES.map(({ id, label, description }) => {
        const row = categories[id] || {};
        return <div className={`notification-matrix-row${row.mandatory ? ' is-mandatory' : ''}`} key={id}>
          <div className="settings-row-copy">
            <span className="settings-row-label">
              {label}
              {row.mandatory && <span className="mandatory-pill"><LockKeyhole size={11}/> Required</span>}
            </span>
            {description && <small>{description}</small>}
          </div>
          <ToggleSwitch checked={row.email} disabled={row.mandatory} onChange={() => toggle(id, 'email')} label={`${label} by email`}/>
          <ToggleSwitch checked={row.inApp} disabled={row.mandatory} onChange={() => toggle(id, 'inApp')} label={`${label} in app`}/>
        </div>;
      })}
    </div>}
  </SettingsSection>;
}

// Keep the participant-facing name available for the unified account page.
export const ParticipantNotificationSettings = NotificationSettings;
