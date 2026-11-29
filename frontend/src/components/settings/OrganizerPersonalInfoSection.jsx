import React, { useEffect, useState } from 'react';
import { IdCard } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../context/ToastContext';
import { profileSettingsService } from '../../services/profileSettingsService';
import { FormField } from '../common/ui';
import { CharacterCounter, PhoneInput } from '../common/FormControls';
import { SettingsSection } from './SettingsSection';
import { countryFromPhone, hasError, serverErrors } from '../../utils/validation';
import { validateProfileDetails, validateSocialLinks } from '../../utils/profileSettings';

const SOCIAL_FIELDS = [
  { key: 'website', label: 'Website', placeholder: 'https://yourcompany.com' },
  { key: 'linkedinUrl', label: 'LinkedIn', placeholder: 'https://linkedin.com/in/yourname' },
  { key: 'twitterUrl', label: 'X (Twitter)', placeholder: 'https://x.com/yourhandle' },
  { key: 'instagramUrl', label: 'Instagram', placeholder: 'https://instagram.com/yourhandle' },
  { key: 'facebookUrl', label: 'Facebook', placeholder: 'https://facebook.com/yourpage' },
];

function formFromProfile(profile) {
  return {
    name: profile?.name || '',
    email: profile?.email || '',
    mobile: profile?.mobile || '',
    country: profile?.country || countryFromPhone(profile?.mobile),
    designation: profile?.designation || '',
    location: profile?.location || '',
    bio: profile?.bio || '',
    website: profile?.website || '',
    linkedinUrl: profile?.linkedinUrl || '',
    twitterUrl: profile?.twitterUrl || '',
    instagramUrl: profile?.instagramUrl || '',
    facebookUrl: profile?.facebookUrl || '',
  };
}

export function OrganizerPersonalInfoSection({ profile, setState }) {
  const { setUser } = useAuth();
  const notify = useToast();
  const [saved, setSaved] = useState(() => formFromProfile(profile));
  const [form, setForm] = useState(() => formFromProfile(profile));
  const [errors, setErrors] = useState({});
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!profile) return;
    const next = formFromProfile(profile);
    setSaved(next);
    setForm(next);
  }, [profile]);

  const dirty = JSON.stringify(form) !== JSON.stringify(saved);

  function change(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  }

  function cancel() {
    setForm(saved);
    setErrors({});
    setNotice('');
  }

  async function save() {
    const nextErrors = { ...validateProfileDetails(form, 'ORGANIZER'), ...validateSocialLinks(form) };
    setErrors(nextErrors);
    if (hasError(nextErrors)) {
      setNotice('Please correct the highlighted fields.');
      return;
    }
    setBusy(true);
    setNotice('');
    try {
      const payload = {
        name: form.name.trim(),
        mobile: form.mobile.trim(),
        country: form.country,
        designation: form.designation.trim(),
        location: form.location.trim(),
        bio: form.bio.trim(),
        ...Object.fromEntries(SOCIAL_FIELDS.map(({ key }) => [key, form[key].trim()])),
      };
      const updated = await profileSettingsService.updateProfile(payload);
      const next = formFromProfile(updated);
      setState((current) => ({ ...current, profile: updated }));
      setUser((current) => {
        const merged = { ...(current || {}), ...updated };
        try { localStorage.setItem('user', JSON.stringify(merged)); } catch { /* Storage can be blocked. */ }
        return merged;
      });
      setSaved(next);
      setForm(next);
      notify('Personal information saved.');
    } catch (requestError) {
      setNotice(requestError.message);
      setErrors(serverErrors(requestError));
      notify(requestError.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return <SettingsSection
    title="Personal information"
    description="Details associated with your organizer account. Email is verified by Eventora and cannot be changed here."
    icon={IdCard}
    onSave={save}
    onCancel={cancel}
    dirty={dirty}
    busy={busy}
    footerNote="Social links are optional and appear on your public organizer profile."
  >
    {notice && <div className="notice notice-error" role="alert">{notice}</div>}
    <div className="settings-fields account-personal-fields">
      <FormField label="Full name" required error={errors.name} counter={<CharacterCounter value={form.name} max={100}/>}>
        <input value={form.name} onChange={(event) => change('name', event.target.value)} maxLength={100} autoComplete="name"/>
      </FormField>
      <FormField
        label="Email address"
        hint={profile?.verification?.email ? '✓ Verified email address.' : 'This email is not verified yet.'}
      >
        <input value={form.email} disabled readOnly autoComplete="email"/>
      </FormField>
      <PhoneInput
        label="Phone number"
        value={form.mobile}
        country={form.country}
        onChange={(value) => change('mobile', value)}
        onCountryChange={(value) => change('country', value)}
        error={errors.mobile}
      />
      <FormField label="Designation" error={errors.designation}>
        <input value={form.designation} onChange={(event) => change('designation', event.target.value)} maxLength={120} placeholder="Founder, Event Manager…"/>
      </FormField>
      <FormField label="Location" error={errors.location}>
        <input value={form.location} onChange={(event) => change('location', event.target.value)} maxLength={160} placeholder="City, Country"/>
      </FormField>
      <FormField label="About you" error={errors.bio} counter={<CharacterCounter value={form.bio} max={500}/>}>
        <textarea value={form.bio} onChange={(event) => change('bio', event.target.value)} maxLength={500} rows={3} placeholder="A short introduction for attendees"/>
      </FormField>
    </div>

    <fieldset className="account-social-fields">
      <legend>Social links</legend>
      <p className="form-hint">Use full URLs beginning with https://. Leave a field empty to remove that link.</p>
      <div className="settings-fields">
        {SOCIAL_FIELDS.map(({ key, label, placeholder }) => <FormField key={key} label={label} error={errors[key]}>
          <input type="url" value={form[key]} onChange={(event) => change(key, event.target.value)} placeholder={placeholder} maxLength={2048}/>
        </FormField>)}
      </div>
    </fieldset>
  </SettingsSection>;
}
