// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../../context/AuthContext';
import { ThemeProvider } from '../../context/ThemeContext';
import { ToastProvider } from '../../context/ToastContext';
import ParticipantAccount from './ParticipantAccount';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  put: vi.fn(),
  post: vi.fn(),
  del: vi.fn(),
}));

vi.mock('../../services/api', () => ({
  api: { get: mocks.get, put: mocks.put, post: mocks.post, delete: mocks.del },
}));

const user = {
  id: 'participant-id',
  role: 'PARTICIPANT',
  name: 'Pat Participant',
  email: 'pat@example.test',
  mobile: '+91 9876543210',
  city: 'Pune',
  state: 'Maharashtra',
  country: 'India',
  isActive: true,
  hasPhoto: false,
  verification: { email: true, phone: false, twoFactor: false },
};
const overview = {
  totalRegistrations: 3,
  upcomingEvents: 1,
  completedEvents: 2,
  cancelledRegistrations: 0,
};
const preferences = {
  theme: 'dark',
  compactLayout: false,
  language: 'en',
  timezone: 'UTC',
  dateFormat: 'DD/MM/YYYY',
  timeFormat: '24h',
  currency: 'INR',
  sidebarCollapsed: false,
  profileVisibility: 'PRIVATE',
  emailNotifications: true,
  notifyEvents: true,
  profileLanguage: 'en',
  preferredCategories: '',
};
const notificationCategories = {
  events: { email: true, inApp: true },
  tickets: { email: true, inApp: true },
  payments: { email: true, inApp: true },
  account: { email: true, inApp: true },
  reminders: { email: false, inApp: true },
  promotions: { email: false, inApp: false },
  transactional: { email: true, inApp: true, mandatory: true },
  security: { email: true, inApp: true, mandatory: true },
};
const sessions = [
  { id: 's-1', deviceLabel: 'Chrome on Windows', browser: 'Chrome', os: 'Windows', ipAddress: '192.168.***.1', isCurrent: true, lastActiveAt: '2026-11-29T10:00:00Z', expiresAt: '2026-12-29T10:00:00Z' },
  { id: 's-2', deviceLabel: 'Safari on iPhone', browser: 'Safari', os: 'iOS', ipAddress: '10.0.***.8', isCurrent: false, lastActiveAt: '2026-11-28T10:00:00Z', expiresAt: '2026-12-28T10:00:00Z' },
];

const ok = (data = {}) => Promise.resolve({ data: { data } });

function respond(url) {
  if (url === '/profile') return ok({ user });
  if (url === '/auth/me') return ok({ user });
  if (url === '/settings/preferences' || url === '/participant/preferences') return ok(preferences);
  if (url === '/profile/overview') return ok(overview);
  if (url === '/participant/notification-preferences') return ok({ categories: notificationCategories });
  if (url === '/participant/two-factor') return ok({ enabled: false, setupPending: false, recoveryCodesRemaining: 0 });
  if (url === '/participant/sessions') return ok({ sessions });
  if (url === '/participant/privacy-requests') return ok({ requests: [] });
  return ok();
}

function renderAccount(initialEntry = '/participant/account') {
  localStorage.setItem('token', 'test-token');
  localStorage.setItem('user', JSON.stringify(user));
  return render(
    <ToastProvider>
      <AuthProvider>
        <ThemeProvider>
          <MemoryRouter initialEntries={[initialEntry]}>
            <ParticipantAccount/>
          </MemoryRouter>
        </ThemeProvider>
      </AuthProvider>
    </ToastProvider>,
  );
}

afterEach(() => cleanup());

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  document.documentElement.classList.remove('compact-layout');
  URL.createObjectURL = vi.fn(() => 'blob:account');
  URL.revokeObjectURL = vi.fn();
  HTMLAnchorElement.prototype.click = vi.fn();
  mocks.get.mockImplementation((url) => respond(url));
  mocks.put.mockImplementation((url, body) => ok(
    url === '/participant/preferences' ? { ...preferences, ...body }
      : url === '/participant/notification-preferences' ? { ...notificationCategories, ...body }
        : body || {},
  ));
  mocks.post.mockImplementation(() => ok({ message: 'Saved.', recoveryCodes: [] }));
  mocks.del.mockImplementation(() => ok({ message: 'Session signed out.' }));
});

describe('unified participant account page', () => {
  it('shows all eight sections and real verification status without duplicate account links', async () => {
    renderAccount();

    expect((await screen.findByRole('heading', { level: 1, name: /account/i })).textContent).toContain('settings');
    expect(await screen.findByRole('button', { name: 'Personal profile' })).toBeTruthy();
    for (const label of [
      'Personal profile', 'Password & security', 'Active sessions', 'Notifications',
      'Language & region', 'Appearance', 'Privacy & data', 'Account management',
    ]) {
      expect(screen.getByRole('button', { name: label })).toBeTruthy();
    }

    expect((await screen.findByText(/Email:/)).textContent).toContain('Verified');
    expect(screen.getByText(/Phone:/).textContent).toContain('Not verified');
    expect(screen.getByText(/Two-factor:/).textContent).toContain('Not verified');
    expect(screen.queryByRole('button', { name: 'Profile', exact: true })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Settings', exact: true })).toBeNull();
  });

  it('persists language and region choices through the participant API', async () => {
    renderAccount('/participant/account?section=language');

    const language = await screen.findByLabelText(/language/i);
    expect(language).toBeTruthy();
    fireEvent.change(language, { target: { value: 'hi' } });
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => expect(mocks.put).toHaveBeenCalledWith('/participant/preferences', { language: 'hi' }));
  });

  it('locks mandatory notification channels while saving optional preferences', async () => {
    renderAccount('/participant/account?section=notifications');

    const requiredEmail = await screen.findByRole('switch', { name: 'Security notices by email' });
    expect(requiredEmail.disabled).toBe(true);
    expect(requiredEmail.checked).toBe(true);

    fireEvent.click(screen.getByRole('switch', { name: 'Event updates by email' }));
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => expect(mocks.put).toHaveBeenCalledWith(
      '/participant/notification-preferences',
      expect.objectContaining({ events: { email: false, inApp: true } }),
    ));
    const patch = mocks.put.mock.calls.find(([url]) => url === '/participant/notification-preferences')[1];
    expect(patch.security).toBeUndefined();
  });

  it('marks the current session and revokes another device after confirmation', async () => {
    renderAccount('/participant/account?section=sessions');

    expect(await screen.findByText('Chrome on Windows')).toBeTruthy();
    expect(screen.getByText('This device')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Sign out' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    fireEvent.click(screen.getByRole('button', { name: 'Revoke' }));

    await waitFor(() => expect(mocks.del).toHaveBeenCalledWith('/participant/sessions/s-2'));
  });

  it('changes the password through the participant endpoint', async () => {
    renderAccount('/participant/account?section=security');

    fireEvent.change((await screen.findAllByLabelText(/current password/i))[0], { target: { value: 'StrongPass123!' } });
    fireEvent.change(screen.getByLabelText(/^new password/i), { target: { value: 'AnotherPass123!' } });
    fireEvent.change(screen.getAllByLabelText(/confirm new password/i)[0], { target: { value: 'AnotherPass123!' } });
    fireEvent.click(screen.getByRole('button', { name: /update password/i }));

    await waitFor(() => expect(mocks.put).toHaveBeenCalledWith('/participant/password', {
      currentPassword: 'StrongPass123!',
      newPassword: 'AnotherPass123!',
    }));
  });

  it('requires a password before data export and a typed word before deactivation', async () => {
    renderAccount('/participant/account?section=privacy');

    fireEvent.click(await screen.findByRole('button', { name: /download my data/i }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(mocks.post).not.toHaveBeenCalled();

    fireEvent.change(screen.getAllByLabelText(/confirm current password/i)[0], { target: { value: 'StrongPass123!' } });
    fireEvent.click(screen.getByRole('button', { name: /download my data/i }));
    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/participant/data-export', { password: 'StrongPass123!' }));

    fireEvent.click(screen.getByRole('button', { name: 'Account management' }));
    fireEvent.click(await screen.findByRole('button', { name: /deactivate account/i }));
    fireEvent.change(screen.getAllByLabelText(/current password/i)[0], { target: { value: 'StrongPass123!' } });
    fireEvent.change(screen.getByLabelText(/type DEACTIVATE to confirm/i), { target: { value: 'DELETE' } });
    fireEvent.click(screen.getByRole('button', { name: /review request/i }));
    expect(await screen.findByText(/type DEACTIVATE exactly/i)).toBeTruthy();
    expect(mocks.post).not.toHaveBeenCalledWith('/participant/deactivation-request', expect.anything());

    fireEvent.change(screen.getByLabelText(/type DEACTIVATE to confirm/i), { target: { value: 'DEACTIVATE' } });
    fireEvent.click(screen.getByRole('button', { name: /review request/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /deactivate account/i }));

    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/participant/deactivation-request', {
      password: 'StrongPass123!',
      reason: '',
    }));
  });
});
