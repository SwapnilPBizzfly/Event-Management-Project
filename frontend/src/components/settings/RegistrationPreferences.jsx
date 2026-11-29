import React from 'react';
import { TicketCheck } from 'lucide-react';
import { SettingsSection } from './SettingsSection';
import { SettingsFields } from './SettingsFields';

const fields = [
  { key: 'registrationConfirmations', label: 'Registration confirmations', type: 'toggle', description: 'Confirmation when you register for an event.' },
  { key: 'notifyReminders', label: 'Event reminders', type: 'toggle', description: 'Reminders before an event you joined starts.' },
  { key: 'ticketNotifications', label: 'Ticket notifications', type: 'toggle', description: 'Ticket issuance, updates and check-in notices.' },
  { key: 'notifyEvents', label: 'Event updates', type: 'toggle', description: 'Schedule or venue changes for your registered events.' },
];

export function RegistrationPreferences({ values, errors = {}, onChange, onSave, onCancel, dirty, busy }) {
  return <SettingsSection
    title="Registration preferences"
    description="Control what you hear about after registering for events."
    icon={TicketCheck}
    onSave={onSave}
    onCancel={onCancel}
    dirty={dirty}
    busy={busy}
  >
    <SettingsFields fields={fields} values={values} errors={errors} onChange={onChange}/>
  </SettingsSection>;
}
