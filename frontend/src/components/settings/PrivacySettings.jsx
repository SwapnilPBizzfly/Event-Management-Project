import React from 'react';
import { Download, UserRoundCheck } from 'lucide-react';
import { SettingsSection } from './SettingsSection';
import { SettingsFields } from './SettingsFields';

const fields = [
  { key: 'profileVisibility', label: 'Profile visibility', type: 'select', options: [{ value: 'PRIVATE', label: 'Private — only me' }, { value: 'PUBLIC', label: 'Public — visible to signed-in members' }], description: 'Controls whether other members can see your profile details.' },
  { key: 'communicationPreferences', label: 'Communication channels', type: 'chips', options: ['Email', 'In-App', 'SMS'], description: 'Channels you allow Eventora to use for service messages.' },
  { key: 'dataProcessingConsent', label: 'Data processing consent', type: 'toggle', description: 'Allow processing of your data to deliver Eventora services.' },
  { key: 'accountClosureRequested', label: 'Request account closure', type: 'toggle', description: 'Flag your account for closure. Our team will follow up before anything is removed.' },
];

export function PrivacySettings({ values, errors = {}, onChange, onSave, onCancel, dirty, busy, onExport, exporting }) {
  const allFields = values.accountClosureRequested
    ? [...fields, { key: 'closureReason', label: 'Reason for closure (optional)', type: 'textarea', maxLength: 500, placeholder: 'Tell us why you are closing your account.' }]
    : fields;
  return <SettingsSection
    title="Privacy & data"
    description="Control your visibility, communications and personal data."
    icon={UserRoundCheck}
    onSave={onSave}
    onCancel={onCancel}
    dirty={dirty}
    busy={busy}
  >
    <SettingsFields fields={allFields} values={values} errors={errors} onChange={onChange}/>
    <div className="settings-inline-note">
      <Download size={16}/>
      <span>You can export a copy of your account data at any time.</span>
      <button type="button" className="btn btn-outline btn-sm" onClick={onExport} disabled={exporting}>{exporting ? 'Preparing…' : 'Download my data'}</button>
    </div>
  </SettingsSection>;
}
