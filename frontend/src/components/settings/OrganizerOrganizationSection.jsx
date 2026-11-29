import React, { useEffect, useState } from 'react';
import { Building2, Link2, Mail, Phone } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { usePrivateImage } from '../../hooks/usePrivateImage';
import { profileSettingsService } from '../../services/profileSettingsService';
import { FormField } from '../common/ui';
import { ProfileAvatar, ProfileAvatarUpload } from '../profile/ProfileAvatar';
import { SettingsSection } from './SettingsSection';
import { hasError, serverErrors } from '../../utils/validation';
import { validateSocialLinks } from '../../utils/profileSettings';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^\+?[\d\s()-]{1,30}$/;

function formFromOrganization(organization) {
  return {
    name: organization?.name || '',
    email: organization?.email || '',
    contactNumber: organization?.contactNumber || '',
    website: organization?.website || '',
    address: organization?.address || '',
    description: organization?.description || '',
  };
}

function validate(form) {
  const errors = validateSocialLinks(form);
  const name = form.name.trim();
  if (name.length < 2 || name.length > 160) errors.name = 'Enter an organization name between 2 and 160 characters.';
  if (form.email && (form.email.length > 254 || !EMAIL_PATTERN.test(form.email))) {
    errors.email = 'Enter a valid organization email address.';
  }
  if (form.contactNumber && !PHONE_PATTERN.test(form.contactNumber.trim())) {
    errors.contactNumber = 'Enter a valid contact number.';
  }
  if (form.address.length > 500) errors.address = 'Address must be 500 characters or fewer.';
  if (form.description.length > 2000) errors.description = 'Description must be 2000 characters or fewer.';
  return errors;
}

export function OrganizerOrganizationSection({ organization, profile, setState }) {
  const notify = useToast();
  const logo = usePrivateImage(organization?.hasLogo ? '/organization/logo' : '', Boolean(organization?.hasLogo));
  const [saved, setSaved] = useState(() => formFromOrganization(organization));
  const [form, setForm] = useState(() => formFromOrganization(organization));
  const [errors, setErrors] = useState({});
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(null);
  const [logoError, setLogoError] = useState('');
  const [logoSuccess, setLogoSuccess] = useState('');

  useEffect(() => {
    const next = formFromOrganization(organization);
    setSaved(next);
    setForm(next);
  }, [organization]);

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
    const nextErrors = validate(form);
    setErrors(nextErrors);
    if (hasError(nextErrors)) {
      setNotice('Please correct the highlighted fields.');
      return;
    }
    setBusy(true);
    setNotice('');
    try {
      const payload = Object.fromEntries(Object.entries(form).map(([key, value]) => [key, String(value).trim()]));
      const updated = await profileSettingsService.updateOrganization(payload);
      setState((current) => ({ ...current, organization: updated }));
      setSaved(formFromOrganization(updated));
      setForm(formFromOrganization(updated));
      notify('Organization details saved.');
    } catch (requestError) {
      setNotice(requestError.message);
      setErrors(serverErrors(requestError));
      notify(requestError.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function uploadLogo(file) {
    setUploading(true);
    setLogoError('');
    setLogoSuccess('');
    setProgress(0);
    try {
      await profileSettingsService.uploadLogo(file, setProgress);
      const updated = await profileSettingsService.getOrganization();
      setState((current) => ({ ...current, organization: updated }));
      logo.refresh();
      setLogoSuccess('Organization logo saved successfully.');
      notify('Organization logo updated.');
    } catch (requestError) {
      setLogoError(requestError.message);
      notify(requestError.message, 'error');
    } finally {
      setUploading(false);
      setProgress(null);
    }
  }

  async function removeLogo() {
    setUploading(true);
    setLogoError('');
    setLogoSuccess('');
    try {
      await profileSettingsService.removeLogo();
      const updated = await profileSettingsService.getOrganization();
      setState((current) => ({ ...current, organization: updated }));
      logo.clear();
      setLogoSuccess('Organization logo removed.');
      notify('Organization logo removed.');
    } catch (requestError) {
      setLogoError(requestError.message);
      notify(requestError.message, 'error');
    } finally {
      setUploading(false);
    }
  }

  return <SettingsSection
    title="Organization"
    description="The organization associated with your organizer account and shown on your events."
    icon={Building2}
    onSave={save}
    onCancel={cancel}
    dirty={dirty}
    busy={busy}
    footerNote="This organization is owned by your account and cannot be transferred from this page."
  >
    {notice && <div className="notice notice-error" role="alert">{notice}</div>}
    <div className="account-organization-owner">
      <ProfileAvatar name={organization?.name || form.name} url={logo.url} size="medium" label="Organization logo"/>
      <div>
        <strong>{form.name || 'Your organization'}</strong>
        <span>Linked to {profile?.name || 'your account'} · {profile?.email || '—'}</span>
      </div>
    </div>

    <div className="settings-fields account-organization-fields">
      <FormField label="Organization name" required error={errors.name}>
        <input value={form.name} onChange={(event) => change('name', event.target.value)} maxLength={160} placeholder="Your organization name"/>
      </FormField>
      <FormField label="Organization email" error={errors.email}>
        <input type="email" value={form.email} onChange={(event) => change('email', event.target.value)} maxLength={254} placeholder="hello@yourcompany.com"/>
      </FormField>
      <FormField label="Contact number" error={errors.contactNumber}>
        <input value={form.contactNumber} onChange={(event) => change('contactNumber', event.target.value)} maxLength={30} placeholder="+91 98765 43210"/>
      </FormField>
      <FormField label="Website" error={errors.website}>
        <input type="url" value={form.website} onChange={(event) => change('website', event.target.value)} maxLength={2048} placeholder="https://yourcompany.com"/>
      </FormField>
      <FormField label="Address" error={errors.address}>
        <textarea value={form.address} onChange={(event) => change('address', event.target.value)} maxLength={500} rows={2}/>
      </FormField>
      <FormField label="Description" error={errors.description}>
        <textarea value={form.description} onChange={(event) => change('description', event.target.value)} maxLength={2000} rows={3} placeholder="Tell attendees about your organization"/>
      </FormField>
    </div>

    <div className="account-organization-contact">
      <span><Mail size={14}/>{form.email || 'No organization email'}</span>
      <span><Phone size={14}/>{form.contactNumber || 'No contact number'}</span>
      <span><Link2 size={14}/>{form.website || 'No website'}</span>
    </div>

    <ProfileAvatarUpload
      name={form.name}
      url={logo.url}
      label="Organization logo"
      hint="PNG, JPEG or WebP · Maximum 2 MB. Your logo appears beside your organization name."
      onUpload={uploadLogo}
      onRemove={removeLogo}
      uploading={uploading}
      progress={progress}
      error={logoError || logo.error}
      success={logoSuccess}
    />
  </SettingsSection>;
}
