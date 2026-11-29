import React from 'react';
import { Globe } from 'lucide-react';
import { SettingsSection } from './SettingsSection';
import { SettingsFields } from './SettingsFields';
import { CURRENCIES, DATE_FORMATS, LANGUAGES, TIMEZONES, TIME_FORMATS } from '../../utils/profileSettings';

const fields = [
  { key: 'language', label: 'Language', type: 'select', options: LANGUAGES, description: 'Saved to your account. Only implemented translations are applied in the interface.' },
  { key: 'timezone', label: 'Timezone', type: 'select', options: TIMEZONES, description: 'Used for event times and account dates.' },
  { key: 'dateFormat', label: 'Date format', type: 'select', options: DATE_FORMATS },
  { key: 'timeFormat', label: 'Time format', type: 'select', options: TIME_FORMATS },
  { key: 'currency', label: 'Display currency', type: 'select', options: CURRENCIES, description: 'Controls how prices are displayed. Payments still use the currency chosen at checkout.' },
  { key: 'sidebarCollapsed', label: 'Start with sidebar collapsed', type: 'toggle', description: 'Keep more room for content when you sign in.' },
];

export function LanguageRegionSettings({ includeSidebar = true, ...props }) {
  const visibleFields = includeSidebar
    ? fields
    : fields.filter(({ key }) => key !== 'sidebarCollapsed');
  return <SettingsSection
    title="Language & region"
    description="Set how dates, times, prices and navigation appear across Eventora."
    icon={Globe}
    {...props}
  >
    <SettingsFields fields={visibleFields} values={props.values || {}} errors={props.errors} onChange={props.onChange}/>
    <p className="settings-help">The interface is currently available in English. Your saved language is stored for when a translation is available.</p>
  </SettingsSection>;
}
