import React, { useState } from 'react';
import { Building2 } from 'lucide-react';
import { SettingsSection } from './SettingsSection';
import { FormField } from '../common/ui';
import { FileUpload } from '../common/FormControls';
import { PHOTO_MAX_SIZE, PHOTO_TYPES, ProfileAvatar } from '../profile/ProfileAvatar';

export function OrganizationSettings({
  values, errors = {}, onChange, onSave, onCancel, dirty, busy,
  logoUrl = '', onUploadLogo, onRemoveLogo, uploading = false, progress = null, logoError = '',
}) {
  const [file, setFile] = useState(null);
  const set = (key) => (event) => onChange(key, event.target.value);

  function handleFiles(files) {
    const next = files[0] || null;
    setFile(next);
    if (next) onUploadLogo(next);
    else if (logoUrl) onRemoveLogo();
  }

  return <SettingsSection
    title="Organization settings"
    description="Public-facing details for your organizer profile."
    icon={Building2}
    onSave={onSave}
    onCancel={onCancel}
    dirty={dirty}
    busy={busy}
  >
    <div className="profile-photo-row">
      <ProfileAvatar name={values.name} url={logoUrl} size="medium" label="Organization logo"/>
      <FileUpload
        label="Organization logo"
        files={file ? [file] : []}
        onChange={handleFiles}
        onError={() => {}}
        accept={PHOTO_TYPES}
        maxSize={PHOTO_MAX_SIZE}
        maxFiles={1}
        uploading={uploading}
        progress={progress}
        verifyContent
        error={logoError}
        hint="PNG, JPEG or WebP up to 2 MB. The logo is served privately from your account."
      />
    </div>
    <div className="settings-fields">
      <FormField label="Organization name" required error={errors.name}>
        <input value={values.name || ''} onChange={set('name')} maxLength={160}/>
      </FormField>
      <FormField label="Organization email" error={errors.email}>
        <input type="email" value={values.email || ''} onChange={set('email')} maxLength={254}/>
      </FormField>
      <FormField label="Contact number" error={errors.contactNumber}>
        <input value={values.contactNumber || ''} onChange={set('contactNumber')} maxLength={30}/>
      </FormField>
      <FormField label="Website" error={errors.website} hint="https://example.com">
        <input value={values.website || ''} onChange={set('website')} maxLength={200}/>
      </FormField>
      <FormField label="Organization address" error={errors.address}>
        <textarea rows={2} value={values.address || ''} onChange={set('address')} maxLength={500}/>
      </FormField>
      <FormField label="Organization description" error={errors.description}>
        <textarea rows={4} value={values.description || ''} onChange={set('description')} maxLength={2000}/>
      </FormField>
    </div>
  </SettingsSection>;
}
