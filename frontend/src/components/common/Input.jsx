import React from 'react';

// Reusable controlled text/number input with inline accessibility wiring.
export default function Input({
  name,
  label,
  value,
  onChange,
  error,
  hint,
  counter = false,
  maxLength,
  required = false,
  id,
  ...props
}) {
  const inputId = id || `ce-${name}`;
  const describedBy = [hint && `${inputId}-hint`, error && `${inputId}-error`].filter(Boolean).join(' ') || undefined;
  return (
    <div className={`ce-field ${error ? 'ce-field-invalid' : ''}`}>
      <label htmlFor={inputId}>
        {label}
        {required && <span className="ce-required" aria-hidden="true"> *</span>}
      </label>
      <input
        {...props}
        id={inputId}
        name={name}
        value={value ?? ''}
        maxLength={maxLength}
        onChange={onChange}
        aria-required={required || undefined}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={describedBy}
      />
      {(hint || (counter && maxLength)) && (
        <div className="ce-field-meta">
          {hint && <small id={`${inputId}-hint`}>{hint}</small>}
          {counter && maxLength && (
            <span className="ce-counter" aria-label={`${String(value || '').length} of ${maxLength} characters`}>
              {String(value || '').length}/{maxLength}
            </span>
          )}
        </div>
      )}
      {error && <p className="ce-error" id={`${inputId}-error`} role="alert">{error}</p>}
    </div>
  );
}
