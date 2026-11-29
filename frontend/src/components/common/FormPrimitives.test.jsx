// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import Input from './Input';
import Select from './Select';
import Checkbox from './Checkbox';
import DatePicker from './DatePicker';
import Textarea from './Textarea';
import FileUpload from './FileUpload';

describe('Create Event form primitives', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('wires labels, counters and field errors accessibly', () => {
    render(
      <Input
        name="title" label="Event title" required counter maxLength={160} value="Hello"
        onChange={() => {}} error="Title is required."
      />,
    );
    expect(screen.getByLabelText(/Event title/).getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText('5/160')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toBe('Title is required.');
  });

  it('renders controlled selects, dates, textareas and checkboxes', () => {
    const onCheckbox = vi.fn();
    render(
      <>
        <Select name="category" label="Category" value="MEETUP" options={[{ value: 'MEETUP', label: 'Meetup' }]} onChange={() => {}} />
        <DatePicker name="startDate" label="Start date" value="2030-06-01" onChange={() => {}} />
        <Textarea name="description" label="Description" counter maxLength={5000} value="Details" onChange={() => {}} />
        <Checkbox name="enableWaitlist" label="Enable waitlist" description="Hold extra interest" checked={false} onChange={onCheckbox} />
      </>,
    );
    expect(screen.getByLabelText('Category').value).toBe('MEETUP');
    expect(screen.getByLabelText(/Start date/).type).toBe('date');
    expect(screen.getByLabelText('Description').tagName).toBe('TEXTAREA');
    fireEvent.click(screen.getByLabelText(/Enable waitlist/));
    expect(onCheckbox).toHaveBeenCalledWith('enableWaitlist', true);
  });

  it('accepts a valid image, previews it and blocks unsupported files', () => {
    vi.stubGlobal('URL', { ...URL, createObjectURL: vi.fn(() => 'blob:preview'), revokeObjectURL: vi.fn() });
    const onChange = vi.fn();
    const onError = vi.fn();
    const renderUpload = (value) => render(<FileUpload value={value} onChange={onChange} onError={onError} />);
    const { rerender } = renderUpload(null);

    const input = screen.getByLabelText(/Event image/);
    const png = new File(['bytes'], 'cover.png', { type: 'image/png' });
    fireEvent.change(input, { target: { files: [png] } });
    expect(onChange).toHaveBeenCalledWith(png);
    rerender(<FileUpload value={png} onChange={onChange} onError={onError} />);
    expect(screen.getByAltText('Selected event cover preview')).toBeTruthy();

    const bad = new File(['nope'], 'virus.exe', { type: 'application/x-msdownload' });
    fireEvent.change(input, { target: { files: [bad] } });
    expect(onError).toHaveBeenCalledWith('Choose a JPG, PNG or WebP image.');
  });
});
