import React from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { SettingsSection } from './SettingsSection';
import { SettingsFields } from './SettingsFields';
import { EVENT_CATEGORIES, LANGUAGES, TIMEZONES } from '../../utils/profileSettings';

const LOCATIONS = ['Online', 'Bengaluru', 'Delhi', 'Mumbai', 'Hyderabad', 'Chennai', 'Pune', 'Singapore', 'London', 'New York'];

const fields = [
  { key: 'language', label: 'Preferred language', type: 'select', options: LANGUAGES },
  { key: 'timezone', label: 'Timezone', type: 'select', options: TIMEZONES },
  { key: 'preferredCategories', label: 'Preferred event categories', type: 'chips', options: EVENT_CATEGORIES, description: 'Used to personalise event recommendations.' },
  { key: 'preferredLocations', label: 'Preferred event locations', type: 'chips', options: LOCATIONS, description: 'Events in these locations are prioritised for you.' },
];

export function PersonalPreferences({ values, errors = {}, onChange, onSave, onCancel, dirty, busy }) {
  return <SettingsSection
    title="Personal preferences"
    description="Tailor the events and experience you see."
    icon={SlidersHorizontal}
    onSave={onSave}
    onCancel={onCancel}
    dirty={dirty}
    busy={busy}
  >
    <SettingsFields fields={fields} values={values} errors={errors} onChange={onChange}/>
  </SettingsSection>;
}
