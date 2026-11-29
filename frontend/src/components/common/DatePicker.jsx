import React from 'react';
import Input from './Input';

// Reusable controlled date picker built on the native date control so keyboard
// and screen-reader behaviour comes from the browser.
export default function DatePicker({ name, label, value, onChange, min, max, error, hint, required = true }) {
  return (
    <Input
      type="date"
      name={name}
      label={label}
      value={value}
      onChange={onChange}
      min={min || undefined}
      max={max || undefined}
      error={error}
      hint={hint}
      required={required}
    />
  );
}
