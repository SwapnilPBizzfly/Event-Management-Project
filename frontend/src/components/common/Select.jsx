import React from 'react';

const normalize = (option) => (typeof option === 'string' ? { value: option, label: option } : option);

// Reusable controlled select. Options may be strings or { value, label }.
export default function Select({
  name,
  label,
  value,
  onChange,
  options = [],
  placeholder,
  error,
  hint,
  required = false,
  id,
  ...props
}) {
  const selectId = id || `ce-${name}`;
  const describedBy = [hint && `${selectId}-hint`, error && `${selectId}-error`].filter(Boolean).join(' ') || undefined;
  return (
    <div className={`ce-field ${error ? 'ce-field-invalid' : ''}`}>
      <label htmlFor={selectId}>
        {label}
        {required && <span className="ce-required" aria-hidden="true"> *</span>}
      </label>
      <select
        {...props}
        id={selectId}
        name={name}
        value={value ?? ''}
        onChange={onChange}
        aria-required={required || undefined}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={describedBy}
      >
        {placeholder && <option value="" disabled>{placeholder}</option>}
        {options.map((entry) => {
          const option = normalize(entry);
          return <option key={option.value} value={option.value}>{option.label}</option>;
        })}
      </select>
      {hint && <div className="ce-field-meta"><small id={`${selectId}-hint`}>{hint}</small></div>}
      {error && <p className="ce-error" id={`${selectId}-error`} role="alert">{error}</p>}
    </div>
  );
}
