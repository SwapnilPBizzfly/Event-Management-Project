import React from 'react';

// Controlled checkbox. onChange is called with (name, checked).
export default function Checkbox({
  id,
  name,
  label,
  description,
  checked = false,
  onChange,
  error,
  disabled = false,
  className = '',
}) {
  const inputId = id || `ce-${name}`;
  return (
    <div className={`ce-check ${error ? 'ce-field-invalid' : ''} ${className}`.trim()}>
      <input
        type="checkbox"
        id={inputId}
        name={name}
        checked={Boolean(checked)}
        disabled={disabled}
        onChange={(event) => onChange?.(name, event.target.checked)}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={description ? `${inputId}-description` : undefined}
      />
      <label htmlFor={inputId}>
        <span className="ce-check-label">{label}</span>
        {description && <span className="ce-check-description" id={`${inputId}-description`}>{description}</span>}
        {error && <span className="ce-error" role="alert">{error}</span>}
      </label>
    </div>
  );
}
