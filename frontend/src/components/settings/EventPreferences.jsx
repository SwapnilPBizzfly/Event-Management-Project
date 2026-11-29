import React from 'react';
import { CalendarCog } from 'lucide-react';
import { SettingsSection } from './SettingsSection';
import { SettingsFields } from './SettingsFields';
import { EVENT_CATEGORIES } from '../../utils/profileSettings';

const fields = [
  { key: 'defaultEventCategory', label: 'Default event category', type: 'select', placeholder: 'No default', options: EVENT_CATEGORIES },
  { key: 'defaultEventVisibility', label: 'Default event visibility', type: 'select', options: [{ value: 'PUBLIC', label: 'Public' }, { value: 'PRIVATE', label: 'Private' }] },
  { key: 'registrationOpen', label: 'Open registrations by default', type: 'toggle', description: 'New events accept registrations immediately.' },
  { key: 'registrationAutoConfirm', label: 'Auto-confirm registrations', type: 'toggle', description: 'Send confirmation as soon as a participant registers.' },
  { key: 'reminderLeadHours', label: 'Event reminder lead time (hours)', type: 'number', min: 1, max: 168, description: 'Between 1 and 168 hours before the event.' },
  { key: 'defaultTicketKind', label: 'Default ticket type', type: 'select', options: ['FREE', 'STANDARD', 'PREMIUM', 'VIP'] },
  { key: 'defaultTicketPrice', label: 'Default ticket price', type: 'number', min: 0, step: '0.01', description: 'Used to pre-fill new ticket categories.' },
];

export function EventPreferences({ values, errors = {}, onChange, onSave, onCancel, dirty, busy }) {
  return <SettingsSection
    title="Event preferences"
    description="Defaults applied when you create a new event."
    icon={CalendarCog}
    onSave={onSave}
    onCancel={onCancel}
    dirty={dirty}
    busy={busy}
  >
    <SettingsFields fields={fields} values={values} errors={errors} onChange={onChange}/>
  </SettingsSection>;
}
