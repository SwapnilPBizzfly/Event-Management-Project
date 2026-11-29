import React, { useCallback, useEffect, useState } from 'react';
import { Database, Download, FileText, LockKeyhole } from 'lucide-react';
import { SettingsSection } from './SettingsSection';
import { PasswordInput } from '../common/FormControls';
import { participantAccountService } from '../../services/participantAccountService';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';

export function PrivacyDataSettings({ profile, overview, overviewRows, service = participantAccountService, error: initialError = '' }) {
  const { formatDate } = useTheme();
  const notify = useToast();
  const [password, setPassword] = useState('');
  const [error, setError] = useState(initialError);
  const [exporting, setExporting] = useState(false);
  const [requests, setRequests] = useState([]);

  const load = useCallback(async () => {
    try {
      setRequests(await service.listPrivacyRequests());
    } catch (requestError) {
      setError(requestError.message);
    }
  }, [service]);

  useEffect(() => { load().catch(() => {}); }, [load]);

  async function exportData(event) {
    event.preventDefault();
    if (!password) {
      setError('Enter your current password to export your data.');
      return;
    }
    setExporting(true);
    setError('');
    try {
      const payload = await service.exportData(password);
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `eventora-account-data-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      setPassword('');
      await load();
      notify('Your data export is ready.');
    } catch (requestError) {
      setError(requestError.message);
      notify(requestError.message, 'error');
    } finally {
      setExporting(false);
    }
  }

  return <SettingsSection
    title="Privacy & data"
    description="Review the data Eventora holds for you and download a portable copy."
    icon={Database}
    footerNote="Financial and registration records may be retained where required by law, even after a closure request."
  >
    {error && <div className="notice notice-error" role="alert">{error}</div>}
    <div className="privacy-data-overview">
      <div><FileText size={16}/><span><strong>Personal data</strong><small>{profile?.name || '—'} · {profile?.email || '—'} · {profile?.mobile || 'Not provided'}</small></span></div>
      <div><Database size={16}/><span><strong>Activity data</strong><small>{overviewRows
        ? Object.values(overviewRows).join(' · ')
        : `${overview?.totalRegistrations ?? 0} registrations · ${overview?.upcomingEvents ?? 0} upcoming events`}</small></span></div>
      <div><LockKeyhole size={16}/><span><strong>Security data</strong><small>Tracked sessions, password history and two-factor settings are included in exports as safety metadata.</small></span></div>
    </div>

    <form className="privacy-export-form" onSubmit={exportData} noValidate>
      <PasswordInput
        label="Confirm current password"
        value={password}
        onChange={setPassword}
        required
        autoComplete="current-password"
        hint="A password check is required before personal data is exported."
      />
      <button type="submit" className="btn btn-outline btn-sm" disabled={exporting}>
        <Download size={14}/> {exporting ? 'Preparing export…' : 'Download my data'}
      </button>
    </form>

    <div className="privacy-request-history">
      <h3>Recent requests</h3>
      {requests.length === 0 ? <p className="settings-inline-note">No privacy requests yet.</p> : <ul>
        {requests.map((row) => <li key={row.id}>
          <span>{row.type.replace('_', ' ').toLowerCase()}</span>
          <span className={`request-status status-${String(row.status).toLowerCase()}`}>{row.status}</span>
          <small>{formatDate(row.createdAt)}</small>
        </li>)}
      </ul>}
    </div>
  </SettingsSection>;
}
