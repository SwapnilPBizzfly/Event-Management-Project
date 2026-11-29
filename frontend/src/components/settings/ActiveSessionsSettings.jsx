import React, { useCallback, useEffect, useState } from 'react';
import { LogOut, MonitorSmartphone, RefreshCw, ShieldCheck } from 'lucide-react';
import { SettingsSection } from './SettingsSection';
import { participantAccountService } from '../../services/participantAccountService';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';

export function ActiveSessionsSettings({ onSignedOut, service = participantAccountService }) {
  const { formatDateTime } = useTheme();
  const when = (value) => (value ? formatDateTime(value) : '—');
  const notify = useToast();
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setSessions(await service.getSessions());
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, [service]);

  useEffect(() => { load().catch(() => {}); }, [load]);

  async function run(action, message) {
    setBusy(true);
    setError('');
    try {
      await action();
      notify(message);
      await load();
    } catch (requestError) {
      setError(requestError.message);
      notify(requestError.message, 'error');
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  }

  async function signOutCurrent() {
    try {
      await service.logout();
    } catch {
      // A revoked or expired token is already effectively signed out.
    } finally {
      onSignedOut?.();
    }
  }

  const others = sessions.filter((session) => !session.isCurrent);

  return <SettingsSection
    title="Active sessions"
    description="Review where you are signed in and close devices you do not recognise."
    icon={MonitorSmartphone}
    footerNote="Only device type, browser, operating system and a masked IP address are shown. Tokens are never displayed."
  >
    {error && <div className="notice notice-error" role="alert">{error}</div>}
    {loading ? <div className="settings-inline-note">Loading active sessions…</div> : (
      <div className="session-list">
        {sessions.length === 0 && <div className="settings-inline-note">No active sessions were found.</div>}
        {sessions.map((session) => <article className={`session-item${session.isCurrent ? ' is-current' : ''}`} key={session.id}>
          <span className="session-device-icon" aria-hidden="true"><MonitorSmartphone size={20}/></span>
          <div className="session-details">
            <div className="session-title">
              <strong>{session.deviceLabel || 'Unknown device'}</strong>
              {session.isCurrent && <span className="session-current-badge"><ShieldCheck size={12}/> This device</span>}
            </div>
            <p>
              {session.browser || 'Unknown browser'} · {session.os || 'Unknown OS'}
              {session.ipAddress ? ` · ${session.ipAddress}` : ''}
            </p>
            <small>Last active {when(session.lastActiveAt)} · Expires {when(session.expiresAt)}</small>
          </div>
          {!session.isCurrent && (
            confirm === session.id ? (
              <div className="session-confirm">
                <span>Sign this device out?</span>
                <button type="button" className="btn btn-outline btn-xs" onClick={() => setConfirm(null)} disabled={busy}>Cancel</button>
                <button type="button" className="btn btn-danger btn-xs" onClick={() => run(
                  () => service.revokeSession(session.id),
                  'That session has been signed out.',
                )} disabled={busy}>Revoke</button>
              </div>
            ) : (
              <button type="button" className="btn btn-outline btn-xs" onClick={() => setConfirm(session.id)} disabled={busy}>Sign out</button>
            )
          )}
        </article>)}
      </div>
    )}
    <div className="session-bulk-actions">
      <button
        type="button"
        className="btn btn-outline btn-sm"
        onClick={() => run(() => service.revokeOtherSessions(), 'Other sessions have been signed out.')}
        disabled={busy || !others.length}
      >
        <RefreshCw size={14}/> Sign out other devices
      </button>
      <button type="button" className="btn btn-ghost btn-sm" onClick={signOutCurrent} disabled={busy}>
        <LogOut size={14}/> Sign out this device
      </button>
    </div>
  </SettingsSection>;
}
