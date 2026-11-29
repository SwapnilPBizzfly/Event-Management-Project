import React, { useCallback, useEffect, useState } from 'react';
import { LogOut, RefreshCw, Settings2, Trash2, UserX } from 'lucide-react';
import { SettingsSection } from './SettingsSection';
import { ConfirmationModal, FormField } from '../common/ui';
import { PasswordInput } from '../common/FormControls';
import { participantAccountService } from '../../services/participantAccountService';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';

const EMPTY = { password: '', reason: '', confirmation: '' };
const ACTIONS = {
  deactivate: {
    label: 'Deactivate account',
    word: 'DEACTIVATE',
    title: 'Deactivate your account?',
    description: 'Your account will be signed out and marked inactive immediately. Contact support to reactivate it.',
  },
  delete: {
    label: 'Request deletion',
    word: 'DELETE',
    title: 'Request account deletion?',
    description: 'Our team will review the request. Records required for financial and legal purposes are retained.',
  },
};

export function AccountManagementSettings({ onDeactivated, onSignedOut, service = participantAccountService, deactivationImmediate = true }) {
  const { formatDate } = useTheme();
  const notify = useToast();
  const [mode, setMode] = useState('');
  const [form, setForm] = useState(EMPTY);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [requests, setRequests] = useState([]);

  const load = useCallback(async () => {
    try {
      setRequests(await service.listPrivacyRequests());
    } catch (requestError) {
      setError(requestError.message);
    }
  }, [service]);

  useEffect(() => { load().catch(() => {}); }, [load]);

  function start(nextMode) {
    setMode(nextMode);
    setForm(EMPTY);
    setError('');
    setConfirmOpen(false);
  }

  function review(event) {
    event.preventDefault();
    if (!form.password) {
      setError('Enter your current password to continue.');
      return;
    }
    if (form.confirmation !== ACTIONS[mode].word) {
      setError(`Type ${ACTIONS[mode].word} exactly to continue.`);
      return;
    }
    setError('');
    setConfirmOpen(true);
  }

  async function confirm() {
    const action = ACTIONS[mode];
    setBusy(true);
    try {
      const result = mode === 'deactivate'
        ? await service.deactivationRequest({ password: form.password, reason: form.reason })
        : await service.deletionRequest({ password: form.password, reason: form.reason });
      notify(result.message);
      setConfirmOpen(false);
      setMode('');
      setForm(EMPTY);
      await load();
      if (mode === 'deactivate') onDeactivated?.();
    } catch (requestError) {
      setError(requestError.message);
      setConfirmOpen(false);
      notify(requestError.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function signOutOthers() {
    setBusy(true);
    try {
      const result = await service.revokeOtherSessions();
      notify(result.message || 'Other sessions have been signed out.');
      await load();
    } catch (requestError) {
      setError(requestError.message);
      notify(requestError.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return <SettingsSection
    title="Account management"
    description="Control account closure requests and sign devices out of your account."
    icon={Settings2}
    footerNote={deactivationImmediate
      ? 'Nothing is deleted immediately. Deactivation signs you out; deletion requests are reviewed by Eventora.'
      : 'Nothing is deleted immediately. Deactivation and deletion requests are reviewed by Eventora; financial records are retained where required.'}
  >
    {error && <div className="notice notice-error" role="alert">{error}</div>}
    <div className="account-management-actions">
      <button type="button" className="btn btn-outline btn-sm" onClick={signOutOthers} disabled={busy}>
        <LogOut size={14}/> Sign out other devices
      </button>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => start('deactivate')} disabled={busy || Boolean(mode)}>
        <UserX size={14}/> {ACTIONS.deactivate.label}
      </button>
      <button type="button" className="btn btn-ghost btn-sm is-danger" onClick={() => start('delete')} disabled={busy || Boolean(mode)}>
        <Trash2 size={14}/> {ACTIONS.delete.label}
      </button>
    </div>

    {mode && <form className="account-management-form danger-zone" onSubmit={review} noValidate>
      <h3>{ACTIONS[mode].title}</h3>
      <PasswordInput
        label="Current password"
        value={form.password}
        onChange={(value) => setForm((current) => ({ ...current, password: value }))}
        required
        autoComplete="current-password"
        hint="Re-enter your password to confirm this request."
      />
      <FormField label="Reason (optional)">
        <textarea
          value={form.reason}
          onChange={(event) => setForm((current) => ({ ...current, reason: event.target.value }))}
          maxLength={500}
          rows={3}
          placeholder="Tell us why you are making this request"
        />
      </FormField>
      <FormField label={`Type ${ACTIONS[mode].word} to confirm`} required>
        <input
          value={form.confirmation}
          onChange={(event) => setForm((current) => ({ ...current, confirmation: event.target.value }))}
          placeholder={ACTIONS[mode].word}
        />
      </FormField>
      <div className="settings-actions">
        <button type="submit" className="btn btn-danger btn-sm" disabled={busy}><RefreshCw size={14}/> Review request</button>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => start('')} disabled={busy}>Cancel</button>
      </div>
    </form>}

    <div className="privacy-request-history">
      <h3>Request history</h3>
      {requests.length === 0 ? <p className="settings-inline-note">No privacy requests yet.</p> : <ul>
        {requests.map((row) => <li key={row.id}>
          <span>{row.type.replace('_', ' ').toLowerCase()}</span>
          <span className={`request-status status-${String(row.status).toLowerCase()}`}>{row.status}</span>
          <small>{formatDate(row.createdAt)}</small>
        </li>)}
      </ul>}
    </div>

    <ConfirmationModal
      open={confirmOpen}
      title={mode ? ACTIONS[mode].title : 'Confirm request'}
      description={mode === 'deactivate' && !deactivationImmediate
        ? 'Your request will be recorded for review. Your account stays active until Eventora confirms the closure.'
        : mode ? ACTIONS[mode].description : ''}
      confirmLabel={mode === 'deactivate' ? 'Deactivate account' : 'Submit request'}
      danger
      busy={busy}
      onConfirm={confirm}
      onCancel={() => setConfirmOpen(false)}
    />
  </SettingsSection>;
}
