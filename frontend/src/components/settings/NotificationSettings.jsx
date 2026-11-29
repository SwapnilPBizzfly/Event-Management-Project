import React from 'react';
import { BellRing } from 'lucide-react';
import { SettingsSection } from './SettingsSection';
import { SettingsFields } from './SettingsFields';

const commonFields = [
  { key: 'emailNotifications', label: 'Email notifications', type: 'toggle', description: 'Send important account activity to your inbox.' },
  { key: 'inAppNotifications', label: 'In-app notifications', type: 'toggle', description: 'Show alerts in your Eventora notification centre.' },
  { key: 'notifyEvents', label: 'Event updates', type: 'toggle', description: 'Schedule, venue and event information changes.' },
  { key: 'notifySystem', label: 'System announcements', type: 'toggle', description: 'Platform notices and subscription activity.' },
  { key: 'securityAlerts', label: 'Security alerts', type: 'toggle', description: 'Password and account security events.' },
  { key: 'promotionalAnnouncements', label: 'Promotional announcements', type: 'toggle', description: 'Occasional product news and event recommendations.' },
];

const organizerFields = [
  { key: 'notifyRegistrations', label: 'Registration confirmations', type: 'toggle', description: 'New registrations and cancellations for your events.' },
  { key: 'notifyReminders', label: 'Event reminders', type: 'toggle', description: 'Reminders before your events start.' },
  { key: 'paymentNotifications', label: 'Payment notifications', type: 'toggle', description: 'Payment and payout activity for your events.' },
];

const participantFields = [
  { key: 'registrationConfirmations', label: 'Registration confirmations', type: 'toggle', description: 'Confirmation of every event registration.' },
  { key: 'notifyReminders', label: 'Event reminders', type: 'toggle', description: 'Reminders for events you are attending.' },
  { key: 'ticketNotifications', label: 'Ticket notifications', type: 'toggle', description: 'Ticket issuance, updates and check-in notices.' },
];

export function NotificationSettings({ role, values, errors = {}, onChange, onSave, onCancel, dirty, busy }) {
  const fields = [...commonFields, ...(role === 'ORGANIZER' ? organizerFields : participantFields)];
  return <SettingsSection
    title="Notification preferences"
    description="Choose the updates you receive and where they are delivered."
    icon={BellRing}
    onSave={onSave}
    onCancel={onCancel}
    dirty={dirty}
    busy={busy}
    footerNote="Preferences are saved to your account and apply on every device."
  >
    <SettingsFields fields={fields} values={values} errors={errors} onChange={onChange}/>
  </SettingsSection>;
}
