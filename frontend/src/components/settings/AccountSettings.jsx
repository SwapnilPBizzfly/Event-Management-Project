import React from 'react';
import { AtSign, Phone, ShieldAlert } from 'lucide-react';
import { SettingsSection } from './SettingsSection';
import { SettingsFields } from './SettingsFields';
import { DATE_FORMATS, LANGUAGES, TIMEZONES } from '../../utils/profileSettings';

const fields = [
  { key: 'language', label: 'Preferred language', type: 'select', options: LANGUAGES, description: 'Used for dates and interface copy where available.' },
  { key: 'timezone', label: 'Timezone', type: 'select', options: TIMEZONES, description: 'Event times are shown in this timezone.' },
  { key: 'dateFormat', label: 'Date format', type: 'select', options: DATE_FORMATS },
];

export function AccountSettings({ values, errors = {}, profile, onChange, onSave, onCancel, dirty, busy, onNavigate }) {
  return <SettingsSection
    title="Account information"
    description="Your identity and regional preferences."
    icon={AtSign}
    onSave={onSave}
    onCancel={onCancel}
    dirty={dirty}
    busy={busy}
  >
    <div className="settings-readonly-grid">
      <div><span>Email address</span><strong><AtSign size={14}/>{profile?.email || '—'}</strong><small>Email verification is required before changes.</small></div>
      <div><span>Phone number</span><strong><Phone size={14}/>{profile?.mobile || 'Not provided'}</strong><small>Update this from your profile page.</small></div>
    </div>
    <SettingsFields fields={fields} values={values} errors={errors} onChange={onChange}/>
    <div className="settings-inline-note">
      <ShieldAlert size={16}/>
      <span>Need to close your account? Submit a request from Privacy settings.</span>
      <button type="button" className="btn btn-outline btn-sm" onClick={() => onNavigate?.('privacy')}>Go to Privacy</button>
    </div>
  </SettingsSection>;
}
