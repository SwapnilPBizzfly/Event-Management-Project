// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../../context/AuthContext';
import { ThemeProvider } from '../../context/ThemeContext';
import { ToastProvider } from '../../context/ToastContext';
import ParticipantProfile from './ParticipantProfile';
import OrganizerProfile from './OrganizerProfile';
import OrganizerSettings from '../settings/OrganizerSettings';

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
  id: 'organizer-id', role: 'ORGANIZER', name: 'Avery Organizer', email: 'avery@example.test',
  mobile: '+91 9876543210', isActive: true, designation: 'Event Director',
  location: 'Bengaluru', hasPhoto: false,
};
const participant = {
  id: 'participant-id', role: 'PARTICIPANT', name: 'Pat Participant', email: 'pat@example.test',
  mobile: '+1 5551234567', city: 'Pune', state: 'Maharashtra', country: 'India',
  dateOfBirth: '1998-04-12', hasPhoto: false,
};
const preferences = {
  theme: 'light', compactLayout: false, language: 'en', timezone: 'UTC',
  dateFormat: 'DD/MM/YYYY', emailNotifications: true, notifyEvents: true,
  profileVisibility: 'PRIVATE', preferredCategories: '',
};
const organizationDetails = {
  name: 'Avery Events', email: 'hello@example.test', contactNumber: '1234567890',
  website: 'https://example.test', address: '12 Test Street',
  description: 'A test organizer workspace.', hasLogo: false,
};

function respond(url, user, prefs = preferences) {
  if (url === '/profile') return Promise.resolve({ data: { data: { user } } });
  if (url === '/settings/preferences') return Promise.resolve({ data: { data: prefs } });
  if (url === '/profile/overview') return Promise.resolve({ data: { data: { totalRegistrations: 2, upcomingEvents: 1, completedEvents: 1, cancelledRegistrations: 0 } } });
  if (url === '/organization') return Promise.resolve({ data: { data: { organization: organizationDetails } } });
  if (url === '/profile/export') return Promise.resolve({ data: { data: { profile: user, preferences: prefs, registrations: [] } } });
  return Promise.resolve({ data: { data: {} } });
}

function renderWithProviders(ui, user) {
  localStorage.setItem('token', 'test-token');
  localStorage.setItem('user', JSON.stringify(user));
  return render(
    <ToastProvider>
      <AuthProvider>
        <ThemeProvider>
          <MemoryRouter>{ui}</MemoryRouter>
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
  URL.createObjectURL = vi.fn(() => 'blob:test');
  URL.revokeObjectURL = vi.fn();
  HTMLAnchorElement.prototype.click = vi.fn();
  mocks.get.mockImplementation((url) => respond(url, organizer));
  mocks.put.mockImplementation((url, body) => {
    if (url === '/profile') return Promise.resolve({ data: { data: { user: { ...organizer, ...body } } } });
    if (url === '/organization') return Promise.resolve({ data: { data: { organization: { ...organizationDetails, ...body } } } });
    return Promise.resolve({ data: { data: { ...preferences, ...body } } });
  });
  mocks.post.mockResolvedValue({ data: { data: { photoUrl: '/api/profile/photo', version: 1 } } });
});

describe('role-specific profile pages', () => {
  it('lets an organizer edit only organizer fields and cancel changes', async () => {
    renderWithProviders(<OrganizerProfile/>, organizer);
    expect((await screen.findByRole('heading', { name: /organizer profile/i })).textContent).toContain('Organizer');

    expect(await screen.findByText('Designation')).toBeTruthy();
    expect(screen.getByText('Organization information')).toBeTruthy();
    expect(screen.getByText('Total events created')).toBeTruthy();

    fireEvent.click(await screen.findByRole('button', { name: /edit profile/i }));
    const name = screen.getByLabelText(/full name/i);
    fireEvent.change(name, { target: { value: 'Avery Updated' } });
    const designation = screen.getByLabelText(/designation/i);
    fireEvent.change(designation, { target: { value: 'Head of Events' } });

    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));
    await waitFor(() => expect(mocks.put).toHaveBeenCalledWith('/profile', expect.objectContaining({
      name: 'Avery Updated', designation: 'Head of Events',
    })));
    expect(mocks.put.mock.calls[0][1]).not.toHaveProperty('role');
    expect(mocks.put.mock.calls[0][1]).not.toHaveProperty('dateOfBirth');

    fireEvent.click(await screen.findByRole('button', { name: /edit profile/i }));
    fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Discard me' } });
    fireEvent.click(screen.getByRole('button', { name: /cancel changes/i }));
    expect(screen.queryByLabelText(/full name/i)).toBeNull();
  });

  it('saves a staged profile photo and syncs the authenticated user immediately', async () => {
    mocks.get.mockImplementation((url) => respond(url, participant));
    const { container } = renderWithProviders(<ParticipantProfile/>, participant);
    await screen.findByRole('heading', { name: /your profile/i });

    const bytes = Uint8Array.from(
      Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64'),
    );
    const file = new File([bytes], 'avatar.png', { type: 'image/png' });
    fireEvent.change(container.querySelector('input[type="file"]'), { target: { files: [file] } });
    fireEvent.click(await screen.findByRole('button', { name: /save picture/i }));

    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/profile/photo', expect.any(FormData), expect.any(Object)));
    expect(await screen.findByText(/saved successfully/i)).toBeTruthy();
    const stored = JSON.parse(localStorage.getItem('user'));
    expect(stored.hasPhoto).toBe(true);
    expect(stored.avatarVersion).toBeGreaterThan(0);
  });

  it('shows participant-only fields and blocks invalid profile input locally', async () => {
    mocks.get.mockImplementation((url) => respond(url, participant));
    renderWithProviders(<ParticipantProfile/>, participant);
    expect((await screen.findByRole('heading', { name: /your profile/i })).textContent).toContain('profile');

    expect(await screen.findByText('Date of birth')).toBeTruthy();
    expect(screen.getByText('Upcoming events')).toBeTruthy();
    expect(screen.queryByText('Organization information')).toBeNull();

    fireEvent.click(await screen.findByRole('button', { name: /edit profile/i }));
    expect(screen.getByLabelText(/city/i)).toBeTruthy();
    expect(screen.queryByLabelText(/designation/i)).toBeNull();

    fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));
    expect(await screen.findByText(/name is required/i)).toBeTruthy();
    expect(mocks.put).not.toHaveBeenCalledWith('/profile', expect.anything());
  });
});

describe('role-specific settings pages', () => {
  // Participant account/settings coverage lives in ParticipantAccount.test.jsx,
  // which exercises the unified /participant/account page and its APIs.
  it('saves organizer organization details without exposing participant sections', async () => {
    renderWithProviders(<OrganizerSettings/>, organizer);

    fireEvent.click(await screen.findByRole('button', { name: /^organization$/i }));
    const name = await screen.findByLabelText(/organization name/i);
    fireEvent.change(name, { target: { value: 'Avery Events Updated' } });
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => expect(mocks.put).toHaveBeenCalledWith('/organization', expect.objectContaining({
      name: 'Avery Events Updated',
    })));
    expect(screen.queryByRole('button', { name: /registration preferences/i })).toBeNull();
    expect(screen.getByRole('button', { name: /payment & finance/i })).toBeTruthy();
  });
});
