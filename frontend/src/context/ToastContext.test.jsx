// @vitest-environment jsdom
import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ToastProvider, useToast } from './ToastContext';

function Trigger({ message = 'Saved successfully.', type = 'success' }) {
  const notify = useToast();
  return <button type="button" onClick={() => notify(message, type)}>Notify</button>;
}

describe('toast feedback', () => {
  it('announces errors as alerts and allows dismissal', () => {
    render(<ToastProvider><Trigger message="Network error" type="error"/></ToastProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'Notify' }));
    expect(screen.getByRole('alert').textContent).toContain('Network error');
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('does not repeat an identical message that is already visible', () => {
    render(<ToastProvider><Trigger/></ToastProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'Notify' }));
    fireEvent.click(screen.getByRole('button', { name: 'Notify' }));
    expect(screen.getAllByRole('status')).toHaveLength(1);
  });
});
