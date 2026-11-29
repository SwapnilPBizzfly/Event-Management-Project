// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { TwoFactorSettings } from './TwoFactorSettings';

const notify = vi.hoisted(() => vi.fn());

vi.mock('../../context/ToastContext', () => ({ useToast: () => notify }));

function createService() {
  let status = { enabled: false, setupPending: false, recoveryCodesRemaining: 0 };
  return {
    getTwoFactor: vi.fn(async () => status),
    setupTwoFactor: vi.fn(async () => ({
      secret: 'JBSWY3DPEHPK3PXP',
      otpauthUrl: 'otpauth://totp/Eventora:pat?secret=JBSWY3DPEHPK3PXP',
      qrDataUrl: '',
    })),
    verifyTwoFactor: vi.fn(async () => {
      status = {
        enabled: true,
        enabledAt: '2026-11-29T00:00:00Z',
        setupPending: false,
        recoveryCodesRemaining: 2,
      };
      return { recoveryCodes: ['AAAAA-BBBBB', 'CCCCC-DDDDD'] };
    }),
    disableTwoFactor: vi.fn(),
    regenerateRecoveryCodes: vi.fn(),
    recoverTwoFactor: vi.fn(),
  };
}

afterEach(() => cleanup());

beforeEach(() => {
  vi.clearAllMocks();
});

describe('TwoFactorSettings', () => {
  it('requires a password, verifies an authenticator code, and hides the secret afterwards', async () => {
    const service = createService();
    render(<TwoFactorSettings service={service}/>);

    expect(await screen.findByText('Not enabled')).toBeTruthy();
    const password = screen.getByLabelText(/^confirm your password/i);
    expect(password.required).toBe(true);
    fireEvent.change(password, { target: { value: 'StrongPass123!' } });
    fireEvent.click(screen.getByRole('button', { name: /start setup/i }));

    await waitFor(() => expect(service.setupTwoFactor).toHaveBeenCalledWith('StrongPass123!'));
    expect(await screen.findByText('JBSWY3DPEHPK3PXP')).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/6-digit authenticator code/i), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: /enable two-factor/i }));

    await waitFor(() => expect(service.verifyTwoFactor).toHaveBeenCalledWith('123456'));
    expect(await screen.findByText('Enabled')).toBeTruthy();
    expect(await screen.findByText('AAAAA-BBBBB')).toBeTruthy();
    expect(screen.queryByText('JBSWY3DPEHPK3PXP')).toBeNull();
    expect(screen.queryByText(/setup key/i)).toBeNull();
  });
});
