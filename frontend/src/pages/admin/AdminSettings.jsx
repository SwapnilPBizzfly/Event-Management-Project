import React, { useEffect, useState } from 'react';
import { CreditCard, KeyRound, Save, ShieldCheck, UserRound } from 'lucide-react';
import { adminService } from '../../services/adminService';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../context/ToastContext';
import { AdminNotice, AdminPageHeading } from '../../components/admin/AdminPrimitives';

export default function AdminSettings() {
  const { setUser } = useAuth(); const notify = useToast(); const [profile, setProfile] = useState({ name: '', email: '' }); const [password, setPassword] = useState({ currentPassword: '', newPassword: '' }); const [settings, setSettings] = useState({ eventApprovalRequired: false, taxRate: '0', taxLabel: '', gstin: '', currency: 'INR', receiptPrefix: 'RCP', invoicePrefix: 'INV', ticketPrefix: 'TKT', registrationPrefix: 'REG', refundApprovalRequired: true, orderExpiryMinutes: 15 }); const [error, setError] = useState(''); const [loading, setLoading] = useState(true); const [savingProfile, setSavingProfile] = useState(false); const [savingPassword, setSavingPassword] = useState(false); const [savingPlatform, setSavingPlatform] = useState(false);
  useEffect(() => { Promise.all([adminService.profile(), adminService.platformSettings()]).then(([data, platform]) => { setProfile({ name: data.user.name, email: data.user.email }); setSettings((current) => ({ ...current, ...platform.settings })); }).catch((err) => setError(err.message)).finally(() => setLoading(false)); }, []);
  async function saveProfile(event) { event.preventDefault(); setSavingProfile(true); try { const result = await adminService.updateProfile(profile); setProfile({ name: result.user.name, email: result.user.email }); setUser((current) => ({ ...current, ...result.user })); localStorage.setItem('user', JSON.stringify({ ...JSON.parse(localStorage.getItem('user') || '{}'), ...result.user })); notify('Administrator profile updated.'); } catch (err) { notify(err.message, 'error'); } finally { setSavingProfile(false); } }
  async function savePassword(event) { event.preventDefault(); setSavingPassword(true); try { const result = await adminService.changePassword(password); setPassword({ currentPassword: '', newPassword: '' }); notify(result.message); } catch (err) { notify(err.message, 'error'); } finally { setSavingPassword(false); } }
  async function savePlatformSettings() {
    setSavingPlatform(true);
    try {
      const result = await adminService.updatePlatformSettings({
        ...settings,
        taxRate: Number(settings.taxRate) || 0,
        orderExpiryMinutes: Number(settings.orderExpiryMinutes) || 15,
      });
      setSettings((current) => ({ ...current, ...result.settings }));
      notify('Platform settings saved.');
    } catch (err) { notify(err.message, 'error'); }
    finally { setSavingPlatform(false); }
  }
  return <>
    <AdminPageHeading eyebrow="ADMINISTRATION" title="Settings" description="Update your administrator profile and account security."/>
    <AdminNotice error={error}/>
    {loading ? <div className="admin-state"><span className="admin-spinner"/>Loading settings…</div> : <div className="admin-settings-grid">
      <section className="admin-panel"><div className="admin-panel-heading"><div className="admin-settings-title"><span className="admin-settings-icon"><UserRound/></span><div><h2>Admin profile</h2><small>These details are visible to other platform administrators.</small></div></div></div><form className="admin-form admin-settings-form" onSubmit={saveProfile}><label>Full name<input value={profile.name} onChange={(event) => setProfile({ ...profile, name: event.target.value })} minLength="2" maxLength="100" required/></label><label>Email address<input type="email" value={profile.email} onChange={(event) => setProfile({ ...profile, email: event.target.value })} required/></label><div className="admin-readonly"><ShieldCheck size={17}/><span>Role<strong>Super administrator</strong></span></div><button className="admin-primary-button" disabled={savingProfile}><Save size={16}/>{savingProfile ? 'Saving…' : 'Save profile'}</button></form></section>
      <section className="admin-panel"><div className="admin-panel-heading"><div className="admin-settings-title"><span className="admin-settings-icon violet"><KeyRound/></span><div><h2>Change password</h2><small>Use a unique password with at least 12 characters.</small></div></div></div><form className="admin-form admin-settings-form" onSubmit={savePassword}><label>Current password<input type="password" autoComplete="current-password" value={password.currentPassword} onChange={(event) => setPassword({ ...password, currentPassword: event.target.value })} required/></label><label>New password<input type="password" autoComplete="new-password" minLength="12" value={password.newPassword} onChange={(event) => setPassword({ ...password, newPassword: event.target.value })} required/></label><p className="admin-security-note">Changing your password updates the securely hashed credential stored for your account. Passwords and tokens are never shown here.</p><button className="admin-primary-button" disabled={savingPassword}><KeyRound size={16}/>{savingPassword ? 'Updating…' : 'Update password'}</button></form></section>
      <section className="admin-panel"><div className="admin-panel-heading"><div className="admin-settings-title"><span className="admin-settings-icon"><ShieldCheck/></span><div><h2>Event approval</h2><small>Choose whether new organizer events need review before they appear publicly.</small></div></div></div><div className="admin-approval-setting"><div><strong>Require approval for new events</strong><p>{settings.eventApprovalRequired ? 'New events stay hidden until a super admin approves and publishes them.' : 'New organizer events continue to publish immediately, as they do today.'}</p></div><button type="button" role="switch" aria-checked={settings.eventApprovalRequired} aria-label="Require approval for new events" className={`admin-switch ${settings.eventApprovalRequired ? 'on' : ''}`} onClick={() => setSettings((current) => ({ ...current, eventApprovalRequired: !current.eventApprovalRequired }))}><span/></button></div><button className="admin-primary-button" disabled={savingPlatform} onClick={savePlatformSettings}><Save size={16}/>{savingPlatform ? 'Saving…' : 'Save platform settings'}</button></section>
      <section className="admin-panel"><div className="admin-panel-heading"><div className="admin-settings-title"><span className="admin-settings-icon violet"><CreditCard/></span><div><h2>Payment & document settings</h2><small>Server-side pricing inputs used for every checkout and receipt.</small></div></div></div>
        <div className="admin-form admin-settings-form">
          <div className="admin-form-row">
            <label>Tax rate (%)<input type="number" min="0" max="100" step="0.01" value={settings.taxRate} onChange={(event) => setSettings({ ...settings, taxRate: event.target.value })}/></label>
            <label>Tax label<input value={settings.taxLabel || ''} maxLength="100" onChange={(event) => setSettings({ ...settings, taxLabel: event.target.value })} placeholder="GST"/></label>
          </div>
          <div className="admin-form-row">
            <label>GSTIN (optional)<input value={settings.gstin || ''} maxLength="30" onChange={(event) => setSettings({ ...settings, gstin: event.target.value })} placeholder="e.g. 27AAPFU0939F1ZV"/></label>
            <label>Currency<select value={settings.currency || 'INR'} onChange={(event) => setSettings({ ...settings, currency: event.target.value })}><option value="INR">INR — Indian rupee</option></select></label>
          </div>
          <div className="admin-form-row">
            <label>Receipt prefix<input value={settings.receiptPrefix || ''} maxLength="20" onChange={(event) => setSettings({ ...settings, receiptPrefix: event.target.value.toUpperCase() })}/></label>
            <label>Invoice prefix<input value={settings.invoicePrefix || ''} maxLength="20" onChange={(event) => setSettings({ ...settings, invoicePrefix: event.target.value.toUpperCase() })}/></label>
          </div>
          <div className="admin-form-row">
            <label>Ticket prefix<input value={settings.ticketPrefix || ''} maxLength="20" onChange={(event) => setSettings({ ...settings, ticketPrefix: event.target.value.toUpperCase() })}/></label>
            <label>Registration prefix<input value={settings.registrationPrefix || ''} maxLength="20" onChange={(event) => setSettings({ ...settings, registrationPrefix: event.target.value.toUpperCase() })}/></label>
          </div>
          <label>Order expiry (minutes)<input type="number" min="5" max="1440" value={settings.orderExpiryMinutes} onChange={(event) => setSettings({ ...settings, orderExpiryMinutes: event.target.value })}/></label>
          <div className="admin-approval-setting"><div><strong>Require approval for refunds</strong><p>{settings.refundApprovalRequired ? 'Organizer refund requests wait for a super admin.' : 'Organizers can process eligible refunds immediately.'}</p></div><button type="button" role="switch" aria-checked={settings.refundApprovalRequired} aria-label="Require refund approval" className={`admin-switch ${settings.refundApprovalRequired ? 'on' : ''}`} onClick={() => setSettings((current) => ({ ...current, refundApprovalRequired: !current.refundApprovalRequired }))}><span/></button></div>
          <p className="admin-security-note">Gateway keys are read only from server environment variables. Never store them here or in the browser.</p>
          <button className="admin-primary-button" disabled={savingPlatform} onClick={savePlatformSettings}><Save size={16}/>{savingPlatform ? 'Saving…' : 'Save payment settings'}</button>
        </div>
      </section>
    </div>}
  </>;
}
