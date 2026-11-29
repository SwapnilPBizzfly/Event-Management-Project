// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { AuthProvider } from '../../context/AuthContext';
import { ThemeProvider } from '../../context/ThemeContext';
import { ToastProvider } from '../../context/ToastContext';
import OrganizerAccount from './OrganizerAccount';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  put: vi.fn(),
  post: vi.fn(),
  del: vi.fn(),
}));

vi.mock('../../services/api', () => ({
  api: { get: mocks.get, put: mocks.put, post: mocks.post, delete: mocks.del },
}));

const organizer = {
  id: 'organizer-id',
  role: 'ORGANIZER',
  name: 'Avery Organizer',
  email: 'avery@example.test',
  mobile: '+91 9876543210',
  designation: 'Event Director',
  location: 'Bengaluru',
  organizerStatus: 'APPROVED',
  createdAt: '2025-01-15T00:00:00Z',
  hasPhoto: false,
  verification: { email: true, phone: false, twoFactor: false },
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
};
const organization = {
  name: 'Avery Events',
  email: 'hello@example.test',
  contactNumber: '1234567890',
  website: 'https://example.test',
  address: '12 Test Street',
  description: 'A test organizer workspace.',
  hasLogo: false,
};
const categories = {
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
  { id: 's-current', deviceLabel: 'Chrome on Windows', browser: 'Chrome', os: 'Windows', ipAddress: '192.168.***.1', isCurrent: true, lastActiveAt: '2026-11-29T10:00:00Z', expiresAt: '2026-12-29T10:00:00Z' },
  { id: 's-other', deviceLabel: 'Safari on iPhone', browser: 'Safari', os: 'iOS', ipAddress: '10.0.***.8', isCurrent: false, lastActiveAt: '2026-11-28T10:00:00Z', expiresAt: '2026-12-28T10:00:00Z' },
];

const ok = (data = {}) => Promise.resolve({ data: { data } });
let twoFactorState;

function respond(url) {
  if (url === '/profile') return ok({ user: organizer });
  if (url === '/auth/me') return ok({ user: organizer });
  if (url === '/settings/preferences') return ok(preferences);
  if (url === '/profile/overview') return ok({ totalEventsCreated: 3, totalParticipants: 12, verificationStatus: 'APPROVED' });
  if (url === '/organization') return ok({ organization });
  if (url === '/organizer/account/privacy') return ok({ data: { events: '3 event records', participants: '12 registrations' }, requests: [] });
  if (url === '/organizer/account/notification-preferences') return ok({ categories });
  if (url === '/organizer/account/sessions') return ok({ sessions });
  if (url === '/organizer/account/two-factor') return ok(twoFactorState);
  return ok();
}

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{location.search}</output>;
}

function renderAccount(section = 'profile') {
  localStorage.setItem('token', 'test-token');
  localStorage.setItem('user', JSON.stringify(organizer));
  return render(
    <ToastProvider>
      <AuthProvider>
        <ThemeProvider>
          <MemoryRouter initialEntries={[`/organizer/account?section=${section}`]}>
            <LocationProbe/>
            <OrganizerAccount/>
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
  twoFactorState = { enabled: false, setupPending: false, recoveryCodesRemaining: 0 };
  URL.createObjectURL = vi.fn(() => 'blob:organizer-account');
  URL.revokeObjectURL = vi.fn();
  HTMLAnchorElement.prototype.click = vi.fn();
  Element.prototype.scrollIntoView = vi.fn();
  mocks.get.mockImplementation((url) => respond(url));
  mocks.put.mockImplementation((url, body) => {
    if (url === '/settings/preferences') return ok({ ...preferences, ...body });
    if (url === '/profile') return ok({ user: { ...organizer, ...body } });
    if (url === '/organization') return ok({ organization: { ...organization, ...body } });
    if (url === '/organizer/account/notification-preferences') return ok({ categories: { ...categories, ...body } });
    return ok(body || {});
  });
  mocks.post.mockImplementation((url, body) => {
    if (url === '/organizer/account/two-factor/setup') {
      return ok({ secret: 'JBSWY3DPEHPK3PXP', otpauthUrl: 'otpauth://totp/Eventora?secret=JBSWY3DPEHPK3PXP', qrDataUrl: 'data:image/png;base64,AAAA', expiresAt: '2026-11-29T10:10:00Z' });
    }
    if (url === '/organizer/account/two-factor/verify') {
      twoFactorState = { enabled: true, setupPending: false, recoveryCodesRemaining: 8 };
      return ok({ enabled: true, recoveryCodes: ['ABCD1-EFGH2', 'IJKL3-MNOP4'] });
    }
    if (url === '/organizer/account/two-factor/disable') {
      twoFactorState = { enabled: false, setupPending: false, recoveryCodesRemaining: 0 };
      return ok({ enabled: false });
    }
    return ok({ message: 'Saved.' });
  });
  mocks.del.mockResolvedValue(ok({ message: 'Session signed out.' }));
});

describe('organizer account and settings', () => {
  it('renders the exact section registry and real verification status', async () => {
    const { container } = renderAccount();

    expect((await screen.findByRole('heading', { level: 1, name: /account/i })).textContent).toContain('settings');
    await screen.findByRole('button', { name: 'Account Management', exact: true });
    expect([...container.querySelectorAll('.settings-nav-label')].map((node) => node.textContent)).toEqual([
      'ACCOUNT', 'SECURITY', 'PREFERENCES', 'PRIVACY',
    ]);
    expect((await screen.findByText(/Email:/)).textContent).toContain('Verified');
    expect(screen.getByText(/Phone:/).textContent).toContain('Not verified');
    expect(screen.getByText(/Two-factor:/).textContent).toContain('Off');
    expect(screen.getByText(/Organizer:/).textContent).toContain('Verified');

    const sections = [
      ['profile', 'Profile'],
      ['personal-information', 'Personal Information'],
      ['organization', 'Organization'],
      ['password-security', 'Password & Security'],
      ['active-sessions', 'Active Sessions'],
      ['two-factor', 'Two-Factor Authentication'],
      ['notifications', 'Notifications'],
      ['language-region', 'Language & Region'],
      ['appearance', 'Appearance'],
      ['privacy', 'Privacy & Data'],
      ['account-management', 'Account Management'],
    ];
    for (const [id, label] of sections) {
      const button = screen.getByRole('button', { name: label, exact: true });
      fireEvent.click(button);
      expect(screen.getByTestId('location').textContent).toBe(`?section=${id}`);
      expect(button.getAttribute('aria-current')).toBe('page');
    }
    expect(screen.queryByRole('button', { name: 'Profile', exact: false })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Settings', exact: true })).toBeNull();
  });

  it('validates social links before saving organizer personal information', async () => {
    renderAccount('personal-information');

    const website = await screen.findByLabelText(/^Website$/);
    fireEvent.change(website, { target: { value: 'javascript:alert(1)' } });
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));
    expect(await screen.findByText(/website must start with https/i)).toBeTruthy();
    expect(mocks.put).not.toHaveBeenCalledWith('/profile', expect.anything());

    fireEvent.change(website, { target: { value: 'https://example.test/updated' } });
    fireEvent.change(screen.getByLabelText(/^Designation$/), { target: { value: 'Head of Events' } });
    expect(screen.getByText('Unsaved changes')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^cancel$/i }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /keep editing/i }));

    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));
    await waitFor(() => expect(mocks.put).toHaveBeenCalledWith('/profile', expect.objectContaining({
      designation: 'Head of Events',
      website: 'https://example.test/updated',
    })));
    const payload = mocks.put.mock.calls.find(([url]) => url === '/profile')[1];
    expect(payload).not.toHaveProperty('role');
    expect(payload).not.toHaveProperty('email');
  });

  it('saves the owned organization and blocks an empty name', async () => {
    renderAccount('organization');

    const name = await screen.findByLabelText(/^Organization name/);
    expect(screen.getByText(/Linked to Avery Organizer/)).toBeTruthy();
    fireEvent.change(name, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));
    expect(await screen.findByText(/organization name between 2 and 160 characters/i)).toBeTruthy();
    expect(mocks.put).not.toHaveBeenCalledWith('/organization', expect.anything());

    fireEvent.change(name, { target: { value: 'Avery Events Updated' } });
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));
    await waitFor(() => expect(mocks.put).toHaveBeenCalledWith('/organization', expect.objectContaining({
      name: 'Avery Events Updated',
    })));
  });

  it('persists notification channels and keeps mandatory channels locked', async () => {
    renderAccount('notifications');

    const requiredEmail = await screen.findByRole('switch', { name: 'Security notices by email' });
    expect(requiredEmail.disabled).toBe(true);
    expect(requiredEmail.checked).toBe(true);
    expect(screen.getByRole('switch', { name: 'Tickets & registrations by email' })).toBeTruthy();

    fireEvent.click(screen.getByRole('switch', { name: 'Event updates by email' }));
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));
    await waitFor(() => expect(mocks.put).toHaveBeenCalledWith(
      '/organizer/account/notification-preferences',
      expect.objectContaining({ events: { email: false, inApp: true } }),
    ));
    const patch = mocks.put.mock.calls.find(([url]) => url === '/organizer/account/notification-preferences')[1];
    expect(patch.security).toBeUndefined();
    expect(patch.transactional).toBeUndefined();
  });

  it('sets up, verifies and disables two-factor authentication through organizer APIs', async () => {
    renderAccount('two-factor');

    fireEvent.change(await screen.findByLabelText(/^Confirm your password/), { target: { value: 'StrongPass123!' } });
    fireEvent.click(screen.getByRole('button', { name: /start setup/i }));
    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/organizer/account/two-factor/setup', { password: 'StrongPass123!' }));
    expect(await screen.findByText('JBSWY3DPEHPK3PXP')).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/6-digit authenticator code/i), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: /enable two-factor/i }));
    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/organizer/account/two-factor/verify', { code: '123456' }));
    expect(await screen.findByText('ABCD1-EFGH2')).toBeTruthy();

    fireEvent.change(await screen.findByLabelText(/^Current password/), { target: { value: 'StrongPass123!' } });
    fireEvent.change(screen.getByPlaceholderText('6-digit or recovery code'), { target: { value: '654321' } });
    fireEvent.click(screen.getByRole('button', { name: /disable two-factor/i }));
    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/organizer/account/two-factor/disable', {
      password: 'StrongPass123!',
      code: '654321',
    }));
  });

  it('marks the current session, revokes another device and never revokes the current one', async () => {
    renderAccount('active-sessions');

    expect(await screen.findByText('Chrome on Windows')).toBeTruthy();
    expect(screen.getByText('Safari on iPhone')).toBeTruthy();
    expect(screen.getByText('This device')).toBeTruthy();
    const currentArticle = screen.getByText('Chrome on Windows').closest('.session-item');
    expect(within(currentArticle).queryByRole('button', { name: 'Sign out' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    fireEvent.click(screen.getByRole('button', { name: 'Revoke' }));
    await waitFor(() => expect(mocks.del).toHaveBeenCalledWith('/organizer/account/sessions/s-other'));
    expect(mocks.del).not.toHaveBeenCalledWith('/organizer/account/sessions/s-current');
  });

  it('requires reauthentication and explicit confirmation for organizer privacy requests', async () => {
    renderAccount('privacy');

    fireEvent.click(await screen.findByRole('button', { name: /download my data/i }));
    expect(await screen.findByText(/enter your current password to export/i)).toBeTruthy();
    expect(mocks.post).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/^Confirm current password/), { target: { value: 'StrongPass123!' } });
    fireEvent.click(screen.getByRole('button', { name: /download my data/i }));
    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/organizer/account/privacy/export', { password: 'StrongPass123!' }));

    fireEvent.click(screen.getByRole('button', { name: 'Account Management' }));
    fireEvent.click(await screen.findByRole('button', { name: /deactivate account/i }));
    fireEvent.change(screen.getByLabelText(/^Current password/), { target: { value: 'StrongPass123!' } });
    fireEvent.change(screen.getByLabelText(/type DEACTIVATE to confirm/i), { target: { value: 'DELETE' } });
    fireEvent.click(screen.getByRole('button', { name: /review request/i }));
    expect(await screen.findByText(/type DEACTIVATE exactly/i)).toBeTruthy();
    expect(mocks.post).not.toHaveBeenCalledWith('/organizer/account/privacy/deactivate', expect.anything());

    fireEvent.change(screen.getByLabelText(/type DEACTIVATE to confirm/i), { target: { value: 'DEACTIVATE' } });
    fireEvent.click(screen.getByRole('button', { name: /review request/i }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/your request will be recorded for review/i)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: /deactivate account/i }));
    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/organizer/account/privacy/deactivate', {
      password: 'StrongPass123!',
      reason: '',
    }));
  });

  it('saves appearance and region preferences in their correct sections', async () => {
    renderAccount('appearance');

    expect(await screen.findByText('Compact layout')).toBeTruthy();
    expect(screen.getByText('Start with sidebar collapsed')).toBeTruthy();
    expect(screen.queryByText('Display currency')).toBeNull();
    fireEvent.click(screen.getByRole('switch', { name: 'Start with sidebar collapsed' }));
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));
    await waitFor(() => expect(mocks.put).toHaveBeenCalledWith('/settings/preferences', { sidebarCollapsed: true }));

    fireEvent.click(screen.getByRole('button', { name: 'Language & Region' }));
    const currency = await screen.findByLabelText(/Display currency/);
    expect(screen.queryByText('Start with sidebar collapsed')).toBeNull();
    fireEvent.change(currency, { target: { value: 'USD' } });
    expect(screen.getByText('Unsaved changes')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^cancel$/i }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /discard changes/i }));
    expect((await screen.findByLabelText(/Display currency/)).value).toBe('INR');

    fireEvent.change(screen.getByLabelText(/Display currency/), { target: { value: 'USD' } });
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));
    await waitFor(() => expect(mocks.put).toHaveBeenCalledWith('/settings/preferences', { currency: 'USD' }));
  });

  it('uploads, replaces and removes the profile picture from the top avatar only', async () => {
    const { container } = renderAccount();

    const avatar = await screen.findByRole('button', { name: /upload profile picture for avery organizer/i });
    const summary = container.querySelector('.account-profile-summary');
    expect(summary.textContent).toContain('AO');
    expect(summary.querySelectorAll('.profile-avatar')).toHaveLength(1);
    expect(container.querySelector('.avatar-upload')).toBeNull();
    expect(screen.queryByText(/drag and drop your image here/i)).toBeNull();
    expect(screen.queryByText(/no profile picture yet/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /choose picture/i })).toBeNull();

    const pngBytes = Uint8Array.from(
      Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64'),
    );
    const file = new File([pngBytes], 'organizer.png', { type: 'image/png' });
    const input = summary.querySelector('input[type="file"]');
    fireEvent.change(input, { target: { files: [file] } });

    expect(await screen.findByText('organizer.png')).toBeTruthy();
    expect(screen.getByText(/ready to save/i)).toBeTruthy();
    expect(mocks.post).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /save picture/i }));

    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/profile/photo', expect.any(FormData), expect.any(Object)));
    expect(await screen.findByText(/saved successfully/i)).toBeTruthy();
    await waitFor(() => expect(container.querySelector('.profile-header-avatar-button img')).toBeTruthy());
    const stored = JSON.parse(localStorage.getItem('user'));
    expect(stored.hasPhoto).toBe(true);
    expect(stored.avatarVersion).toBeGreaterThan(0);

    // Replacing reuses the same avatar picker and the same API.
    fireEvent.click(screen.getByRole('button', { name: /change profile picture for avery organizer/i }));
    fireEvent.change(input, { target: { files: [file] } });
    fireEvent.click(await screen.findByRole('button', { name: /save picture/i }));
    await waitFor(() => expect(mocks.post).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(within(summary).getByRole('button', { name: /remove/i })).toBeTruthy());

    fireEvent.click(within(summary).getByRole('button', { name: /remove/i }));
    await waitFor(() => expect(mocks.del).toHaveBeenCalledWith('/profile/photo'));
    await waitFor(() => expect(container.querySelector('.profile-header-avatar-button img')).toBeNull());
    expect(summary.textContent).toContain('AO');
    expect(JSON.parse(localStorage.getItem('user')).hasPhoto).toBe(false);
    expect(avatar.isConnected).toBe(true);
  });
});
