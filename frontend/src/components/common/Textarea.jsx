import React from 'react';

// Reusable controlled multiline field with an optional character counter.
export default function Textarea({
  name,
  label,
  value,
  onChange,
  rows = 5,
  maxLength,
  counter = false,
  error,
  hint,
  placeholder,
  required = false,
}) {
  const textareaId = `ce-${name}`;
  const describedBy = [hint && `${textareaId}-hint`, error && `${textareaId}-error`].filter(Boolean).join(' ') || undefined;
  return (
    <div className={`ce-field ${error ? 'ce-field-invalid' : ''}`}>
      <label htmlFor={textareaId}>
        {label}
        {required && <span className="ce-required" aria-hidden="true"> *</span>}
      </label>
      <textarea
        id={textareaId}
        name={name}
        rows={rows}
        value={value ?? ''}
        maxLength={maxLength}
        placeholder={placeholder}
        onChange={onChange}
        aria-required={required || undefined}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={describedBy}
      />
      {(hint || (counter && maxLength)) && (
        <div className="ce-field-meta">
          {hint && <small id={`${textareaId}-hint`}>{hint}</small>}
          {counter && maxLength && (
            <span className="ce-counter" aria-label={`${String(value || '').length} of ${maxLength} characters`}>
              {String(value || '').length}/{maxLength}
            </span>
          )}
        </div>
      )}
      {error && <p className="ce-error" id={`${textareaId}-error`} role="alert">{error}</p>}
    </div>
  );
}
