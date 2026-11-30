// @vitest-environment jsdom
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Organizer } from './OrganizerPages';
import { organizerService } from '../../services/organizerService';
import { api } from '../../services/api';

const organizer = {
  id: 'organizer-1',
  name: 'Avery Organizer',
  email: 'avery@example.test',
  role: 'ORGANIZER',
};

const future = new Date(Date.now() + 86400000).toISOString();
const snapshot = {
  totalEvents: 4,
  upcomingEvents: 1,
  runningEvents: 1,
  endedEvents: 1,
  cancelledEvents: 1,
  totalRegistrations: 4,
  totalParticipants: 2,
  successfulRegistrations: 3,
  pendingRegistrations: 1,
  cancelledRegistrations: 1,
  feedbackCount: 2,
  activityCount: 1,
  activities: [{ id: 'activity-1', action: 'EVENT_PUBLISHED', description: 'Published the workshop.', createdAt: future }],
  events: [{
    id: 'event-1',
    title: 'Dashboard Workshop',
    eventDate: future,
    venueName: 'Grand Hall',
    eventType: 'WORKSHOP',
    capacity: 10,
    registrationCount: 2,
    availableSeats: 8,
    derivedStatus: 'UPCOMING',
  }],
  recentEvents: [{ id: 'event-1', title: 'Dashboard Workshop', eventDate: future, venueName: 'Grand Hall', derivedStatus: 'upcoming' }],
  upcomingSchedule: [{ id: 'event-1', title: 'Dashboard Workshop', eventDate: future, city: 'Pune', capacity: 10 }],
  recentRegistrations: [],
  analytics: {
    monthlyRegistrations: [{ key: '2026-11', label: 'Nov', count: 4 }],
    statusBreakdown: { UPCOMING: 1, RUNNING: 1, ENDED: 1, CANCELLED: 1 },
    topEvents: [{ id: 'event-1', title: 'Dashboard Workshop', registered: 2, capacity: 10 }],
  },
};

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({ user: organizer }),
}));
vi.mock('../../context/ToastContext', () => ({ useToast: () => vi.fn() }));
vi.mock('../../context/ThemeContext', () => ({
  useTheme: () => ({
    formatCurrency: (value) => `INR ${value}`,
    formatDateTime: (value) => (value ? new Date(value).toISOString().slice(0, 10) : '—'),
    formatDateParts: () => ({ day: '01', month: 'JAN' }),
    formatActivityTimestamp: (value) => (value ? new Date(value).toISOString().slice(0, 10) : '—'),
  }),
}));
vi.mock('../../services/organizerService', () => ({
  organizerService: { dashboard: vi.fn(), profile: vi.fn() },
}));
vi.mock('../../services/eventService', () => ({ eventService: { list: vi.fn() } }));
vi.mock('../../services/api', () => ({ api: { get: vi.fn() } }));
vi.mock('../../components/dashboard/ProfileCard', () => ({
  default: ({ user }) => <div>Profile {user?.name}</div>,
}));
vi.mock('../../components/dashboard/AnalyticsCharts', () => ({
  AnalyticsPanels: () => <div data-testid="analytics-panels">Analytics</div>,
}));
vi.mock('../../components/common/EventImage', () => ({
  default: ({ alt }) => <img alt={alt} />,
}));

function renderDashboard() {
  return render(<MemoryRouter><Organizer/></MemoryRouter>);
}

function statTile(label) {
  return screen.getByText(label).closest('a').textContent;
}

describe('Organizer dashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    organizerService.dashboard.mockResolvedValue(snapshot);
    organizerService.profile.mockResolvedValue(organizer);
    api.get.mockImplementation((url) => {
      if (url === '/payments/organizer/analytics') {
        return Promise.resolve({ data: { data: {
          totalCollection: '1200.00', paidRegistrations: 3, pendingPayments: 1,
          refundAmount: '0.00', netRevenue: '1200.00',
        } } });
      }
      if (url === '/notifications') return Promise.resolve({ data: { data: { notifications: [] } } });
      return Promise.reject(new Error(`Unexpected request: ${url}`));
    });
  });

  it('renders real statistics from the dashboard endpoint', async () => {
    renderDashboard();

    expect(await screen.findByText('TOTAL EVENTS')).toBeTruthy();
    expect(screen.getAllByText('Dashboard Workshop').length).toBeGreaterThan(0);
    expect(statTile('TOTAL EVENTS')).toContain('4');
    expect(statTile('TOTAL PARTICIPANTS')).toContain('2');
    expect(statTile('PENDING')).toContain('1');
    expect(statTile('CANCELLED')).toContain('1');
    expect(statTile('FEEDBACK')).toContain('2');
    expect(screen.getByTestId('analytics-panels')).toBeTruthy();
    expect(organizerService.dashboard).toHaveBeenCalledWith({});
  });

  it('keeps statistics visible when the payments widget fails and offers a retry there', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/payments/organizer/analytics') return Promise.reject(new Error('Payment service unavailable'));
      if (url === '/notifications') return Promise.resolve({ data: { data: { notifications: [] } } });
      return Promise.reject(new Error(`Unexpected request: ${url}`));
    });
    renderDashboard();

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText('Payment service unavailable')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(statTile('TOTAL REGISTRATIONS')).toContain('4');
    expect(screen.queryByRole('heading', { name: 'My Dashboard' })).toBeTruthy();
  });

  it('shows a retryable error when the dashboard itself fails', async () => {
    organizerService.dashboard.mockRejectedValueOnce(new Error('Dashboard temporarily unavailable'));
    renderDashboard();

    expect(await screen.findByText('Dashboard temporarily unavailable')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('TOTAL EVENTS')).toBeTruthy();
    await waitFor(() => expect(organizerService.dashboard).toHaveBeenCalledTimes(2));
  });

  it('refetches with date filters and when refresh is pressed', async () => {
    renderDashboard();
    await screen.findByText('TOTAL EVENTS');

    fireEvent.change(screen.getByLabelText('Dashboard start date'), { target: { value: '2026-12-01' } });
    fireEvent.change(screen.getByLabelText('Dashboard end date'), { target: { value: '2026-12-31' } });
    await waitFor(() => expect(organizerService.dashboard).toHaveBeenLastCalledWith({
      startDate: '2026-12-01', endDate: '2026-12-31',
    }));

    fireEvent.click(screen.getByRole('button', { name: /Refresh/ }));
    await waitFor(() => expect(organizerService.dashboard).toHaveBeenCalledTimes(4));
  });
});
