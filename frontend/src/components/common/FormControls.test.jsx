// @vitest-environment jsdom
import React, { useState } from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { CharacterCounter, DateRangePicker, FileUpload, PhoneInput } from './FormControls';

function UploadHarness({ onError, onChange, ...props }) {
  const [files, setFiles] = useState([]);
  return <FileUpload
    {...props}
    files={files}
    onChange={(next) => { setFiles(next); onChange?.(next); }}
    onError={onError}
  />;
}

describe('shared form controls', () => {
  beforeAll(() => {
    URL.createObjectURL = vi.fn(() => 'blob:preview');
    URL.revokeObjectURL = vi.fn();
  });

  it('renders an accessible character counter', () => {
    render(<CharacterCounter value="hello" max={100}/>);
    expect(screen.getByText('5/100 characters')).toBeTruthy();
  });

  it('builds country-aware phone values from the selected dial code', () => {
    const onChange = vi.fn();
    const onCountryChange = vi.fn();
    render(<PhoneInput value="" country="US" onChange={onChange} onCountryChange={onCountryChange} required/>);

    const input = screen.getByRole('textbox', { name: /mobile number/i });
    const select = screen.getByRole('combobox', { name: /country dialing code/i });
    expect(input.required).toBe(true);

    fireEvent.change(input, { target: { value: '2025550123' } });
    expect(onChange).toHaveBeenLastCalledWith('+1 2025550123');

    fireEvent.change(select, { target: { value: 'GB' } });
    expect(onCountryChange).toHaveBeenCalledWith('GB');
    expect(onChange).toHaveBeenLastCalledWith('+44 2025550123');
  });

  it('validates uploads before handing files to the caller', () => {
    const onChange = vi.fn();
    const onError = vi.fn();
    const { container } = render(
      <UploadHarness accept={['image/png']} maxSize={1000} onChange={onChange} onError={onError}/>,
    );
    const input = container.querySelector('input[type="file"]');
    const valid = new File(['image'], 'poster.png', { type: 'image/png' });
    const invalid = new File(['script'], 'bad.exe', { type: 'application/octet-stream' });

    fireEvent.change(input, { target: { files: [invalid] } });
    expect(onChange).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith(expect.stringMatching(/allowed file type/));

    fireEvent.change(input, { target: { files: [valid] } });
    expect(onChange).toHaveBeenCalledWith([valid]);
    expect(screen.getByText('poster.png')).toBeTruthy();
  });

  it('offers an explicit replace action for a single uploaded file', () => {
    const file = new File(['image'], 'poster.png', { type: 'image/png' });
    render(<FileUpload files={[file]} onChange={() => {}} accept={['image/png']} maxFiles={1}/>);
    expect(screen.getByRole('button', { name: /replace poster\.png/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /remove poster\.png/i })).toBeTruthy();
  });

  it('validates a date range and clears both dates together', () => {
    const onChange = vi.fn();
    const onClear = vi.fn();
    render(<DateRangePicker startDate="2026-06-10" endDate="2026-06-09" onChange={onChange} onClear={onClear}/>);

    expect(screen.getByText(/end date must be on or after start date/i)).toBeTruthy();
    const inputs = screen.getAllByLabelText(/^(From|To)$/);
    fireEvent.change(inputs[1], { target: { value: '2026-06-12' } });
    expect(onChange).toHaveBeenCalledWith({ startDate: '2026-06-10', endDate: '2026-06-12' });
    fireEvent.click(screen.getByRole('button', { name: /clear dates/i }));
    expect(onClear).toHaveBeenCalled();
  });
});
