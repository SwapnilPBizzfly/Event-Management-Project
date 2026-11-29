import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, LockKeyhole, Moon, Sun } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { api } from '../../services/api';
import Footer from '../../components/common/Footer';
import { FormField, LoadingState } from '../../components/common/ui';
import { CharacterCounter, FileUpload, PasswordInput, PhoneInput } from '../../components/common/FormControls';
import { countryFromPhone, hasError, normalizeEmail, serverErrors, validatePassword, validateProfile } from '../../utils/validation';

const preferenceLabels = [
  ['notifyEvents', 'Event updates', 'New events, schedule or venue changes, and attendance updates.'],
  ['notifyRegistrations', 'Registrations', 'New registrations, cancellations, and confirmations.'],
  ['notifyReminders', 'Reminders', '24-hour reminders for events you are attending.'],
  ['notifySystem', 'System & subscriptions', 'Subscription activity and important account notices.'],
];

const PHOTO_MAX_SIZE = 2 * 1024 * 1024;
const PHOTO_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

export default function AccountSettings({ profileOnly = false, settingsOnly = false }) {
  const { user, setUser } = useAuth();
  const { theme, syncTheme } = useTheme();
  const notify = useToast();
  const [form, setForm] = useState({ name: user?.name || '', mobile: user?.mobile || '', country: countryFromPhone(user?.mobile) });
  const [passwordForm, setPasswordForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [preferences, setPreferences] = useState({ theme, notifyEvents: true, notifyRegistrations: true, notifyReminders: true, notifySystem: true });
  const [profileErrors, setProfileErrors] = useState({});
  const [passwordErrors, setPasswordErrors] = useState({});
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoProgress, setPhotoProgress] = useState(null);
  const [photoError, setPhotoError] = useState('');
  const photoUrlRef = useRef('');

  async function loadPhoto() {
    try {
      const response = await api.get('/profile/photo', { responseType: 'blob' });
      if (photoUrlRef.current) URL.revokeObjectURL(photoUrlRef.current);
      const url = URL.createObjectURL(response.data);
      photoUrlRef.current = url;
      setPhotoPreview(url);
    } catch (error) {
      if (error.status !== 404) setPhotoError(error.message);
    }
  }

  useEffect(() => {
    Promise.all([api.get('/profile'), api.get('/settings/preferences')])
      .then(([profile, saved]) => {
        const account = profile.data.data.user;
        setForm({ name: account.name, mobile: account.mobile || '', country: countryFromPhone(account.mobile) });
        // ThemeContext is the single source of truth; keep the context theme
        // here so opening settings cannot cause a late-theme switch.
        setPreferences((current) => ({ ...saved.data.data, theme: current.theme }));
        if (account.hasPhoto) loadPhoto();
      })
      .catch((error) => setMessage(error.message))
      .finally(() => setReady(true));
  }, []);

  useEffect(() => () => {
    if (photoUrlRef.current) URL.revokeObjectURL(photoUrlRef.current);
  }, []);

  async function uploadPhoto(file) {
    if (!file) return;
    setPhotoUploading(true);
    setPhotoProgress(0);
    setPhotoError('');
    const body = new FormData();
    body.append('file', file, file.name);
    try {
      await api.post('/profile/photo', body, {
        onUploadProgress: (event) => {
          if (event.total) setPhotoProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
        },
      });
      await loadPhoto();
      notify('Profile photo updated.');
    } catch (error) {
      setPhotoError(error.message);
      setPhotoFile(null);
    } finally {
      setPhotoUploading(false);
      setPhotoProgress(null);
    }
  }

  async function removePhoto() {
    setPhotoUploading(true);
    setPhotoError('');
    try {
      await api.delete('/profile/photo');
      if (photoUrlRef.current) URL.revokeObjectURL(photoUrlRef.current);
      photoUrlRef.current = '';
      setPhotoPreview('');
      setPhotoFile(null);
      notify('Profile photo removed.');
    } catch (error) {
      setPhotoError(error.message);
    } finally {
      setPhotoUploading(false);
    }
  }

  function handlePhotoFiles(files) {
    const file = files[0] || null;
    setPhotoFile(file);
    if (file) uploadPhoto(file);
    else if (photoPreview) removePhoto();
  }

  async function saveProfile(event) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    const nextErrors = validateProfile(form);
    setProfileErrors(nextErrors);
    if (hasError(nextErrors)) {
      setBusy(false);
      return setMessage('Please correct the highlighted fields.');
    }
    try {
      const response = await api.put('/profile', { name: form.name.trim(), mobile: form.mobile.trim(), country: form.country });
      const updated = response.data.data.user;
      setUser(updated);
      localStorage.setItem('user', JSON.stringify(updated));
      notify('Profile saved.');
    } catch (error) {
      setMessage(error.message);
      setProfileErrors(serverErrors(error));
    } finally {
      setBusy(false);
    }
  }

  async function savePreference(patch, successMessage) {
    const previous = preferences;
    setPreferences({ ...previous, ...patch });
    setMessage('');
    try {
      const response = await api.put('/settings/preferences', patch);
      setPreferences((current) => ({ ...current, ...response.data.data }));
      if (patch.theme) syncTheme(patch.theme);
      notify(successMessage);
    } catch (error) {
      setPreferences(previous);
      setMessage(error.message);
    }
  }

  async function savePassword(event) {
    event.preventDefault();
    setMessage('');
    const nextErrors = validatePassword(passwordForm);
    setPasswordErrors(nextErrors);
    if (hasError(nextErrors)) return setMessage('Please correct the highlighted fields.');
    setBusy(true);
    try {
      await api.put('/profile/password', { currentPassword: passwordForm.currentPassword, newPassword: passwordForm.newPassword });
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPasswordErrors({});
      notify('Password updated successfully.');
    } catch (error) {
      setMessage(error.message);
      setPasswordErrors(serverErrors(error));
    } finally {
      setBusy(false);
    }
  }

  const setProfileField = (key) => (event) => {
    const value = event.target.value;
    setForm((current) => ({ ...current, [key]: value }));
    setProfileErrors((current) => ({ ...current, [key]: undefined }));
  };
  const setProfileValue = (key) => (value) => {
    setForm((current) => ({ ...current, [key]: value }));
    setProfileErrors((current) => ({ ...current, [key]: undefined }));
  };
  const setPasswordValue = (key) => (value) => {
    setPasswordForm((current) => ({ ...current, [key]: value }));
    setPasswordErrors((current) => ({ ...current, [key]: undefined }));
  };

  const initials = String(form.name || user?.name || '?').trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase();

  return <main className="page-shell account-settings-page">
    <div className="page-head"><div className="eyebrow dark-eyebrow">YOUR EVENTORA ACCOUNT</div><h1>{profileOnly ? <>Your <em>profile.</em></> : settingsOnly ? <>Account <em>settings.</em></> : <>Profile & <em>settings.</em></>}</h1><p>Manage your account details, dashboard appearance, and notification preferences.</p></div>
    {message && <div className="notice notice-error" role="alert">{message}</div>}
    {!ready ? <LoadingState label="Loading account settings…"/> : <>
      {!settingsOnly && <section className="dashboard-panel"><h2>Profile</h2>
        <div className="profile-photo-row">
          <span className="profile-photo-avatar" role="img" aria-label="Current profile photo">
            {photoPreview ? <img src={photoPreview} alt="Your profile photo"/> : initials}
          </span>
          <FileUpload
            label="Profile photo"
            files={photoFile ? [photoFile] : []}
            onChange={handlePhotoFiles}
            onError={setPhotoError}
            accept={PHOTO_TYPES}
            maxSize={PHOTO_MAX_SIZE}
            maxFiles={1}
            uploading={photoUploading}
            progress={photoProgress}
            verifyContent
            error={photoError}
            hint="PNG, JPEG or WebP. Images are validated on the server before they are saved."
          />
        </div>
        <form className="event-form" onSubmit={saveProfile} noValidate>
          <FormField label="Name" required error={profileErrors.name} counter={<CharacterCounter value={form.name} max={100}/>}>
            <input required maxLength={100} value={form.name} onChange={setProfileField('name')} autoComplete="name"/>
          </FormField>
          <FormField label="Email address" hint="Email changes are disabled until verification is available.">
            <input disabled value={normalizeEmail(user?.email || '')}/>
          </FormField>
          <PhoneInput
            label="Mobile number"
            value={form.mobile}
            country={form.country}
            onChange={setProfileValue('mobile')}
            onCountryChange={setProfileValue('country')}
            error={profileErrors.mobile}
            hint="Choose your country code, then enter your national number."
          />
          <button className="btn btn-dark" disabled={busy}>{busy ? 'Saving…' : 'Save profile'} <ArrowRight size={16}/></button>
        </form>
      </section>}
      {!profileOnly && <>
        <section className="dashboard-panel"><h2>Appearance</h2><p>Choose a theme for your Eventora account.</p><div className="hero-actions"><button type="button" aria-pressed={preferences.theme === 'light'} className={`btn ${preferences.theme === 'light' ? 'btn-dark' : 'btn-outline'}`} onClick={() => savePreference({ theme: 'light' }, 'Light mode enabled.')}><Sun size={16}/> Light</button><button type="button" aria-pressed={preferences.theme === 'dark'} className={`btn ${preferences.theme === 'dark' ? 'btn-dark' : 'btn-outline'}`} onClick={() => savePreference({ theme: 'dark' }, 'Dark mode enabled.')}><Moon size={16}/> Dark</button></div></section>
        <section className="dashboard-panel"><h2>Notification preferences</h2><p>Choose which updates we save to your notification inbox.</p><div className="preference-list">{preferenceLabels.map(([field, label, description]) => <label className="preference-row" key={field}><span><strong>{label}</strong><small>{description}</small></span><input type="checkbox" checked={Boolean(preferences[field])} onChange={(event) => savePreference({ [field]: event.target.checked }, 'Preference saved.')}/></label>)}</div></section>
        <section className="dashboard-panel"><h2><LockKeyhole size={17}/> Change password</h2><form className="event-form" onSubmit={savePassword} noValidate>
          <PasswordInput label="Current password" value={passwordForm.currentPassword} onChange={setPasswordValue('currentPassword')} error={passwordErrors.currentPassword} required autoComplete="current-password"/>
          <PasswordInput label="New password" value={passwordForm.newPassword} onChange={setPasswordValue('newPassword')} error={passwordErrors.newPassword} required showStrength autoComplete="new-password" hint="Use 8–100 characters with upper, lower and numeric characters."/>
          <PasswordInput label="Confirm new password" value={passwordForm.confirmPassword} onChange={setPasswordValue('confirmPassword')} error={passwordErrors.confirmPassword} required autoComplete="new-password"/>
          <button className="btn btn-dark" disabled={busy}>Update password <ArrowRight size={16}/></button>
        </form></section>
      </>}
    </>}
    <Footer/>
  </main>;
}
