import React, { useState } from 'react';
import { KeyRound, MonitorSmartphone, ShieldCheck } from 'lucide-react';
import { SettingsSection } from './SettingsSection';
import { PasswordInput } from '../common/FormControls';
import { hasError, serverErrors, validatePassword } from '../../utils/validation';

const EMPTY = { currentPassword: '', newPassword: '', confirmPassword: '' };

export function SecuritySettings({ onChangePassword, busy }) {
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [notice, setNotice] = useState('');

  function set(key) {
    return (value) => {
      setForm((current) => ({ ...current, [key]: value }));
      setErrors((current) => ({ ...current, [key]: undefined }));
    };
  }

  async function submit(event) {
    event.preventDefault();
    const nextErrors = validatePassword(form);
    setErrors(nextErrors);
    if (hasError(nextErrors)) {
      setNotice('Please correct the highlighted fields.');
      return;
    }
    setNotice('');
    try {
      await onChangePassword({ currentPassword: form.currentPassword, newPassword: form.newPassword });
      setForm(EMPTY);
    } catch (error) {
      setNotice(error.message);
      setErrors(serverErrors(error));
    }
  }

  return <SettingsSection
    title="Security"
    description="Keep your account protected with a strong, unique password."
    icon={ShieldCheck}
    footerNote="Changing your password also signs out other active sessions."
  >
    <form className="settings-password-form" onSubmit={submit} noValidate>
      {notice && <div className="notice notice-error" role="alert">{notice}</div>}
      <PasswordInput label="Current password" value={form.currentPassword} onChange={set('currentPassword')} error={errors.currentPassword} required autoComplete="current-password"/>
      <PasswordInput label="New password" value={form.newPassword} onChange={set('newPassword')} error={errors.newPassword} required showStrength autoComplete="new-password" hint="At least 8 characters with uppercase, lowercase and a number."/>
      <PasswordInput label="Confirm new password" value={form.confirmPassword} onChange={set('confirmPassword')} error={errors.confirmPassword} required autoComplete="new-password"/>
      <button type="submit" className="btn btn-dark btn-sm" disabled={busy}><KeyRound size={14}/> {busy ? 'Updating…' : 'Update password'}</button>
    </form>
    <div className="settings-inline-note">
      <MonitorSmartphone size={16}/>
      <span>Sessions are tied to your password. Every password change invalidates existing tokens, including other devices.</span>
    </div>
  </SettingsSection>;
}
