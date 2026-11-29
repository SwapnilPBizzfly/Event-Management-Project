// @vitest-environment jsdom
import React, { useState } from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import Modal from './Modal';

function Harness() {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" onClick={() => setOpen(true)}>Open dialog</button>
    <Modal open={open} onClose={() => setOpen(false)} title="Example dialog" description="Accessible dialog test">
      <input type="text" aria-label="Example field"/>
    </Modal>
  </>;
}

describe('accessible modal', () => {
  beforeAll(() => {
    // jsdom does not implement layout, so give focusable nodes an offsetParent.
    Object.defineProperty(HTMLElement.prototype, 'offsetParent', {
      configurable: true,
      get() { return this.parentNode; },
    });
  });

  it('links its title and description, traps focus, restores focus, and closes on Escape', async () => {
    const trigger = render(<Harness/>).getByRole('button', { name: 'Open dialog' });
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog', { name: 'Example dialog' });
    expect(dialog.getAttribute('aria-describedby')).toBeTruthy();
    expect(screen.getByText('Accessible dialog test').id).toBe(dialog.getAttribute('aria-describedby'));

    const close = screen.getByRole('button', { name: 'Close dialog' });
    const field = screen.getByRole('textbox', { name: 'Example field' });
    field.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(close);

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(trigger);
  });
});
