import React from 'react';
import { Monitor, Moon, Palette, Rows3, Sun } from 'lucide-react';
import { SettingsSection } from './SettingsSection';
import { SettingsFields } from './SettingsFields';

const themes = [
  { value: 'light', label: 'Light', description: 'Bright golden palette', icon: Sun },
  { value: 'dark', label: 'Dark', description: 'Warm charcoal palette', icon: Moon },
  { value: 'system', label: 'System default', description: 'Follow your device', icon: Monitor },
];

export function AppearanceSettings({ values, errors = {}, onChange, onSave, onCancel, dirty, busy, includeSidebar = false }) {
  const displayFields = [
    { key: 'compactLayout', label: 'Compact layout', type: 'toggle', description: 'Reduce spacing across cards and tables.' },
  ];
  if (includeSidebar) {
    displayFields.push({ key: 'sidebarCollapsed', label: 'Start with sidebar collapsed', type: 'toggle', description: 'Keep more room for content when you sign in.' });
  }
  return <SettingsSection
    title="Appearance"
    description="Set the visual style of your Eventora workspace."
    icon={Palette}
    onSave={onSave}
    onCancel={onCancel}
    dirty={dirty}
    busy={busy}
  >
    <fieldset className="settings-theme-picker">
      <legend>Theme</legend>
      <div className="theme-choice-grid">
        {themes.map((theme) => {
          const Icon = theme.icon;
          const active = values.theme === theme.value;
          return <button
            key={theme.value}
            type="button"
            className={`theme-choice${active ? ' is-active' : ''}`}
            aria-pressed={active}
            onClick={() => onChange('theme', theme.value)}
          >
            <Icon size={20}/>
            <strong>{theme.label}</strong>
            <small>{theme.description}</small>
          </button>;
        })}
      </div>
    </fieldset>
    <SettingsFields fields={displayFields} values={values} errors={errors} onChange={onChange}/>
    <p className="settings-help"><Rows3 size={14}/> Theme choices are saved to your account and applied automatically on every sign-in.</p>
  </SettingsSection>;
}
