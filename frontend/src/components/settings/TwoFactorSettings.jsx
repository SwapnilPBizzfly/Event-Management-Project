import React, { useCallback, useEffect, useState } from 'react';
import { Check, Copy, KeyRound, RefreshCw, ShieldCheck, ShieldOff } from 'lucide-react';
import { SettingsSection } from './SettingsSection';
import { FormField } from '../common/ui';
import { PasswordInput } from '../common/FormControls';
import { participantAccountService } from '../../services/participantAccountService';
import { useToast } from '../../context/ToastContext';

const EMPTY_SETUP = { password: '' };
const EMPTY_ACTION = { password: '', code: '' };

export function TwoFactorSettings({ service = participantAccountService }) {
  const notify = useToast();
  const [status, setStatus] = useState(null);
  const [setup, setSetup] = useState(null);
  const [setupPassword, setSetupPassword] = useState(EMPTY_SETUP);
  const [action, setAction] = useState(EMPTY_ACTION);
  const [recoveryCodes, setRecoveryCodes] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    try {
      setStatus(await service.getTwoFactor());
    } catch (requestError) {
      setError(requestError.message);
    }
  }, [service]);

  useEffect(() => { load().catch(() => {}); }, [load]);

  async function run(request, message, after) {
    setBusy(true);
    setError('');
    try {
      const result = await request();
      notify(message);
      await after?.(result);
      return result;
    } catch (requestError) {
      setError(requestError.message);
      notify(requestError.message, 'error');
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function beginSetup(event) {
    event.preventDefault();
    const result = await run(
      () => service.setupTwoFactor(setupPassword.password),
      'Scan the authenticator key, then enter a 6-digit code to finish setup.',
      async (value) => { setSetup(value); setRecoveryCodes([]); },
    );
    if (result) setSetupPassword(EMPTY_SETUP);
  }

  async function confirmSetup(event) {
    event.preventDefault();
    const result = await run(
      () => service.verifyTwoFactor(action.code),
      'Two-factor authentication is enabled.',
      async (value) => {
        setRecoveryCodes(value.recoveryCodes || []);
        setSetup(null);
        setAction(EMPTY_ACTION);
        await load();
      },
    );
    if (!result) setAction((current) => ({ ...current, code: '' }));
  }

  async function disable(event) {
    event.preventDefault();
    const result = await run(
      () => service.disableTwoFactor({ password: action.password, code: action.code }),
      'Two-factor authentication has been disabled.',
      async () => { setAction(EMPTY_ACTION); setRecoveryCodes([]); await load(); },
    );
    if (!result) setAction((current) => ({ ...current, code: '' }));
  }

  async function recover(event) {
    event.preventDefault();
    const result = await run(
      () => service.recoverTwoFactor({ password: action.password, code: action.code }),
      'Recovery code accepted. Two-factor authentication has been disabled.',
      async () => { setAction(EMPTY_ACTION); setRecoveryCodes([]); await load(); },
    );
    if (!result) setAction((current) => ({ ...current, code: '' }));
  }

  async function regenerate(event) {
    event.preventDefault();
    await run(
      () => service.regenerateRecoveryCodes({ password: action.password, code: action.code }),
      'New recovery codes generated.',
      (value) => setRecoveryCodes(value.recoveryCodes || []),
    );
  }

  async function copyCodes() {
    if (!navigator.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(recoveryCodes.join('\n'));
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return <SettingsSection
    title="Two-factor authentication"
    description="Add an authenticator app as a second step when you sign in."
    icon={ShieldCheck}
    footerNote="Recovery codes are shown only when generated. Store them somewhere safe; each code works once."
  >
    {error && <div className="notice notice-error" role="alert">{error}</div>}
    <div className="two-factor-status">
      <span className={`two-factor-state${status?.enabled ? ' is-on' : ''}`}>
        {status?.enabled ? <ShieldCheck size={15}/> : <ShieldOff size={15}/>}
        {status?.enabled ? 'Enabled' : status?.setupPending ? 'Setup in progress' : 'Not enabled'}
      </span>
      {status?.recoveryCodesRemaining > 0 && <small>{status.recoveryCodesRemaining} recovery codes available</small>}
    </div>

    {!status?.enabled && !setup && <form className="two-factor-form" onSubmit={beginSetup} noValidate>
      <PasswordInput
        label="Confirm your password"
        value={setupPassword.password}
        onChange={(value) => setSetupPassword({ password: value })}
        required
        autoComplete="current-password"
        hint="Your password is required before a new authenticator can be added."
      />
      <button type="submit" className="btn btn-outline btn-sm" disabled={busy}><KeyRound size={14}/> Start setup</button>
    </form>}

    {setup && <div className="two-factor-setup">
      {setup.qrDataUrl && <img className="two-factor-qr" src={setup.qrDataUrl} alt="Authenticator setup QR code"/>}
      <div className="two-factor-secret">
        <span>Setup key</span>
        <code>{setup.secret}</code>
        <a href={setup.otpauthUrl} target="_blank" rel="noreferrer">Open authenticator link</a>
      </div>
      <form className="two-factor-form" onSubmit={confirmSetup} noValidate>
        <FormField label="6-digit authenticator code" hint="Enter the code from your authenticator app to finish enabling 2FA.">
          <input value={action.code} onChange={(event) => setAction((current) => ({ ...current, code: event.target.value }))} inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="000000"/>
        </FormField>
        <button type="submit" className="btn btn-dark btn-sm" disabled={busy}>{busy ? 'Verifying…' : 'Enable two-factor'}</button>
      </form>
    </div>}

    {recoveryCodes.length > 0 && <div className="recovery-codes" role="status">
      <div className="recovery-codes-head">
        <strong>Save your recovery codes</strong>
        <button type="button" className="btn btn-outline btn-xs" onClick={copyCodes}>
          {copied ? <Check size={13}/> : <Copy size={13}/>} {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <div className="recovery-code-grid">
        {recoveryCodes.map((code) => <code key={code}>{code}</code>)}
      </div>
      <p>Each code can be used once if you lose access to your authenticator.</p>
    </div>}

    {status?.enabled && <div className="two-factor-manage">
      <form className="two-factor-form" onSubmit={disable} noValidate>
        <PasswordInput label="Current password" value={action.password} onChange={(value) => setAction((current) => ({ ...current, password: value }))} required autoComplete="current-password"/>
        <FormField label="Authenticator or recovery code">
          <input value={action.code} onChange={(event) => setAction((current) => ({ ...current, code: event.target.value }))} autoComplete="one-time-code" placeholder="6-digit or recovery code"/>
        </FormField>
        <button type="submit" className="btn btn-outline btn-sm" disabled={busy}>Disable two-factor</button>
      </form>
      <form className="two-factor-form" onSubmit={recover} noValidate>
        <FormField label="Lost your authenticator?" hint="Use an unused recovery code plus your password to turn 2FA off.">
          <div className="two-factor-inline">
            <input value={action.code} onChange={(event) => setAction((current) => ({ ...current, code: event.target.value }))} placeholder="XXXXX-XXXXX"/>
            <button type="submit" className="btn btn-ghost btn-sm" disabled={busy}>Use recovery code</button>
          </div>
        </FormField>
      </form>
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        onClick={regenerate}
        disabled={busy || !action.password || !(/^\d{6}$/.test(action.code) || /^[0-9A-F]{5}-?[0-9A-F]{5}$/.test(String(action.code).trim().toUpperCase()))}
      >
        <RefreshCw size={14}/> Generate new recovery codes
      </button>
    </div>}
  </SettingsSection>;
}
