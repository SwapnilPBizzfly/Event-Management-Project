import React, { useId } from 'react';
import { FieldError, FormField } from '../common/ui';

export function ToggleSwitch({ checked, onChange, label, disabled = false }) {
  return <label className={`toggle-switch${disabled ? ' is-disabled' : ''}`}>
    <input
      type="checkbox"
      role="switch"
      checked={Boolean(checked)}
      onChange={(event) => onChange(event.target.checked)}
      disabled={disabled}
      aria-label={label}
    />
    <span className="toggle-track" aria-hidden="true"><span className="toggle-thumb"/></span>
  </label>;
}

function SettingRow({ field, children }) {
  return <div className="settings-row">
    <div className="settings-row-copy">
      <span className="settings-row-label">{field.label}</span>
      {field.description && <small>{field.description}</small>}
    </div>
    {children}
  </div>;
}

export function SettingsField({ field, value, onChange, error }) {
  const generatedId = useId();
  const id = field.id || generatedId;
  // Multi-choice preferences are stored as comma-separated text on the API.
  const current = field.type === 'chips'
    ? (Array.isArray(value) ? value : String(value || '').split(',').map((item) => item.trim()).filter(Boolean))
    : (value ?? '');

  if (field.type === 'toggle') {
    return <SettingRow field={{ ...field, id }}>
      <ToggleSwitch checked={current} onChange={(next) => onChange(field.key, next)} label={field.label} disabled={field.disabled}/>
    </SettingRow>;
  }

  if (field.type === 'chips') {
    return <fieldset className="settings-field" id={id}>
      <legend>{field.label}</legend>
      {field.description && <small className="form-hint">{field.description}</small>}
      <div className="settings-chips">
        {(field.options || []).map((option) => {
          const optionValue = typeof option === 'string' ? option : option.value;
          const label = typeof option === 'string' ? option : option.label;
          const checked = Array.isArray(current) && current.includes(optionValue);
          return <label key={optionValue} className={`settings-chip${checked ? ' is-selected' : ''}`}>
            <input
              type="checkbox"
              checked={checked}
              onChange={(event) => onChange(
                field.key,
                event.target.checked ? [...current, optionValue] : current.filter((item) => item !== optionValue),
              )}
            />
            {label}
          </label>;
        })}
      </div>
      {error && <FieldError message={error}/>}
    </fieldset>;
  }

  if (field.type === 'textarea') {
    return <FormField label={field.label} error={error} hint={field.description}>
      <textarea id={id} rows={field.rows || 3} maxLength={field.maxLength} value={current} onChange={(event) => onChange(field.key, event.target.value)} placeholder={field.placeholder}/>
    </FormField>;
  }

  if (field.type === 'select') {
    return <FormField label={field.label} error={error} hint={field.description}>
      <select id={id} value={current} onChange={(event) => onChange(field.key, event.target.value)}>
        {field.placeholder && <option value="">{field.placeholder}</option>}
        {(field.options || []).map((option) => {
          const optionValue = typeof option === 'string' ? option : option.value;
          const label = typeof option === 'string' ? option : option.label;
          return <option key={optionValue} value={optionValue}>{label}</option>;
        })}
      </select>
    </FormField>;
  }

  return <FormField label={field.label} error={error} hint={field.description}>
    <input
      id={id}
      type={field.type || 'text'}
      value={current}
      maxLength={field.maxLength}
      min={field.min}
      max={field.max}
      step={field.step}
      placeholder={field.placeholder}
      onChange={(event) => onChange(field.key, field.type === 'number' && event.target.value !== '' ? Number(event.target.value) : event.target.value)}
    />
  </FormField>;
}

export function SettingsFields({ fields = [], values = {}, errors = {}, onChange }) {
  return <div className="settings-fields">
    {fields.map((field) => <SettingsField key={field.key} field={field} value={values[field.key]} error={errors[field.key]} onChange={onChange}/>)}
  </div>;
}
