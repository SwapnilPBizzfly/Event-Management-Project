import React from 'react';
import { CreditCard, LockKeyhole } from 'lucide-react';
import { SettingsSection } from './SettingsSection';
import { SettingsFields } from './SettingsFields';

const fields = [
  { key: 'payoutEnabled', label: 'Enable payouts', type: 'toggle', description: 'Allow collected ticket payments to be scheduled for payout.' },
  { key: 'payoutMethod', label: 'Payout channel', type: 'select', placeholder: 'Not configured', options: [{ value: 'NONE', label: 'None' }, { value: 'BANK', label: 'Bank account' }, { value: 'UPI', label: 'UPI' }] },
  { key: 'paymentNotifications', label: 'Payment notifications', type: 'toggle', description: 'Notify me when a payment is captured or fails.' },
  { key: 'transactionAlerts', label: 'Transaction alerts', type: 'toggle', description: 'Alerts for refunds and settlement activity.' },
];

export function PaymentSettings({ values, errors = {}, onChange, onSave, onCancel, dirty, busy }) {
  return <SettingsSection
    title="Payment & finance preferences"
    description="Non-sensitive preferences for your event payments."
    icon={CreditCard}
    onSave={onSave}
    onCancel={onCancel}
    dirty={dirty}
    busy={busy}
  >
    <div className="settings-inline-note is-secure">
      <LockKeyhole size={16}/>
      <span>Payment credentials and bank details are never displayed or stored by these preferences. Sensitive configuration stays with the secure payment provider.</span>
    </div>
    <SettingsFields fields={fields} values={values} errors={errors} onChange={onChange}/>
  </SettingsSection>;
}
