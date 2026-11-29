// @vitest-environment jsdom
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import ParticipantDashboard from './ParticipantDashboard';
import { api } from '../../services/api';
import { eventService } from '../../services/eventService';
import { notificationService } from '../../services/notificationService';

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'participant-1', name: 'Aarav Sharma', email: 'aarav@example.test', role: 'PARTICIPANT', isActive: true } }),
}));
vi.mock('../../context/ToastContext', () => ({ useToast: () => vi.fn() }));
vi.mock('../../context/ThemeContext', () => ({
  useTheme: () => ({
    formatDate: (value) => (value ? new Date(value).toISOString().slice(0, 10) : '—'),
    formatDateTime: (value) => (value ? new Date(value).toISOString().slice(0, 10) : '—'),
    formatDateParts: (value) => {
      const date = new Date(value);
      return {
        day: String(date.getDate()).padStart(2, '0'),
        month: date.toLocaleString(undefined, { month: 'short' }).toUpperCase(),
      };
    },
  }),
}));
vi.mock('../../services/api', () => ({ api: { get: vi.fn() } }));
vi.mock('../../services/eventService', () => ({ eventService: { list: vi.fn() } }));
vi.mock('../../services/registrationService', () => ({ registrationService: { minePage: vi.fn(), cancel: vi.fn() } }));
vi.mock('../../services/notificationService', () => ({
  notificationService: {
    list: vi.fn(),
    unreadCount: vi.fn(),
    markRead: vi.fn(),
    markUnread: vi.fn(),
    markAllRead: vi.fn(),
    remove: vi.fn(),
    bulkRead: vi.fn(),
    bulkDelete: vi.fn(),
  },
}));

const EVENT_ID = '2f6ec622-e1e0-4bc5-adc0-747d055f1b51';
const NOTICE_ID = '587f88f0-5fc2-49b3-b8a0-1ae469928822';
const futureDate = new Date(Date.now() + 86400000 * 14).toISOString();

const overview = {
  profile: {
    id: 'participant-1',
    name: 'Aarav Sharma',
    email: 'aarav@example.test',
    role: 'PARTICIPANT',
    isActive: true,
  },
  counts: { myRegistrations: 3, completedEvents: 2, cancelledEvents: 1, missedEvents: 4 },
  attendance: { attended: 2, upcoming: 3, missed: 4, cancelled: 1, total: 10 },
  unreadCount: 1,
  notifications: [{
    id: NOTICE_ID,
    type: 'EVENT_UPDATED',
    title: 'Schedule updated',
    message: 'The venue for Garden Morning has changed.',
    createdAt: new Date().toISOString(),
    isRead: false,
    event: { id: EVENT_ID, title: 'Garden Morning', status: 'PUBLISHED' },
  }],
  upcomingRegistrations: [{
    id: 'registration-1',
    status: 'REGISTERED',
    registeredAt: new Date().toISOString(),
    emailSnapshot: 'aarav@example.test',
    event: {
      id: EVENT_ID,
      title: 'Garden Morning',
      eventDate: futureDate,
      venueName: 'Central Lawn',
      location: 'Pune',
      status: 'PUBLISHED',
    },
  }],
  recentRegistrations: [],
};

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname + location.search}</output>;
}

function renderDashboard() {
  return render(
    <MemoryRouter initialEntries={['/participant/dashboard']}>
      <Routes>
        <Route path="*" element={<><LocationProbe/><ParticipantDashboard/></>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('ParticipantDashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockResolvedValue({ data: { data: overview } });
    eventService.list.mockResolvedValue({ events: [] });
    notificationService.markRead.mockResolvedValue({ success: true });
  });

  it('renders real dashboard data from the participant endpoint', async () => {
    renderDashboard();

    expect(screen.getByRole('heading', { name: 'My Dashboard' })).toBeTruthy();
    expect(screen.getByText(/Welcome back, Aarav Sharma\./)).toBeTruthy();
    expect(await screen.findByText('Aarav Sharma')).toBeTruthy();
    expect(screen.getByText('aarav@example.test')).toBeTruthy();

    expect(screen.getByRole('link', { name: /My registrations 3/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Completed events 2/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Missed events 4/ })).toBeTruthy();
    expect(screen.getByText('Your event activity')).toBeTruthy();
    expect(screen.getByText('Recent notifications')).toBeTruthy();
    expect(screen.getByText('Schedule updated')).toBeTruthy();

    expect(api.get).toHaveBeenCalledTimes(1);
    expect(api.get).toHaveBeenCalledWith('/participant/dashboard');
    expect(eventService.list).toHaveBeenCalledWith({ availableOnly: true, limit: 3 });
  });

  it('marks a notification read and opens its event destination', async () => {
    renderDashboard();
    await screen.findByText('Schedule updated');

    fireEvent.click(screen.getByRole('button', { name: 'Open Schedule updated' }));

    await waitFor(() => expect(notificationService.markRead).toHaveBeenCalledWith(NOTICE_ID));
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe(`/participant/events/${EVENT_ID}`));
  });

  it('shows a retryable error state when the dashboard request fails', async () => {
    api.get.mockRejectedValueOnce(new Error('Network unavailable'));
    renderDashboard();

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('Network unavailable');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });
});
