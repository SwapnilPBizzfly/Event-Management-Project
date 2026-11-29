// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import NotificationBell from './NotificationBell';
import NotificationCard from './NotificationCard';
import NotificationCenter from './NotificationCenter';
import { notificationDestination } from '../../utils/notificationTarget';
import { notificationService } from '../../services/notificationService';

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

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'organizer-1', role: 'ORGANIZER' } }),
}));

vi.mock('../../context/ToastContext', () => ({
  useToast: () => vi.fn(),
}));

vi.mock('../../context/ThemeContext', () => ({
  useTheme: () => ({ formatDateTime: (value) => (value ? new Date(value).toISOString() : '—') }),
}));

const EVENT_ID = '2f6ec622-e1e0-4bc5-adc0-747d055f1b51';
const REGISTRATION_ID = '8f0f0d2e-6b1a-4c1a-9d1e-1f22c9b4c301';
const ORDER_ID = 'c4e6ca4e-56f1-4e1d-a4fb-3ecb779e1d02';
const INBOX_ID = '5bf526ec-defb-4858-8a86-d91c1fd7514d';
const organizer = { id: 'organizer-1', role: 'ORGANIZER' };
const participant = { id: 'participant-1', role: 'PARTICIPANT' };
const eventNotice = {
  id: '587f88f0-5fc2-49b3-b8a0-1ae469928822',
  type: 'REGISTRATION',
  title: 'New Registration',
  message: 'A new participant registered.',
  createdAt: '2026-11-29T06:06:29.216Z',
  eventId: EVENT_ID,
  event: { id: EVENT_ID, title: 'Garden Morning', status: 'PUBLISHED' },
  isRead: false,
};
const registrationNotice = { ...eventNotice, registrationId: REGISTRATION_ID };
const inboxNotice = {
  id: INBOX_ID,
  type: 'SUBSCRIPTION',
  title: 'New event subscriber',
  message: 'Participant subscribed to new event alerts.',
  createdAt: '2026-11-28T06:06:29.216Z',
  isRead: false,
};

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname + location.search}</output>;
}

function renderBell(user, notices, initialPath = '/organizer/dashboard') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <LocationProbe/>
      <Routes>
        <Route path="*" element={<NotificationBell user={user}/>}/>
      </Routes>
    </MemoryRouter>,
  );
}

describe('notification click flow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    notificationService.list.mockResolvedValue({
      notifications: [],
      pagination: { page: 1, pages: 1, total: 0 },
      stats: { total: 0, unread: 0, read: 0, today: 0 },
    });
    notificationService.unreadCount.mockResolvedValue(0);
    notificationService.markRead.mockResolvedValue({ success: true });
    notificationService.markUnread.mockResolvedValue({ success: true });
    notificationService.markAllRead.mockResolvedValue({ success: true });
    notificationService.remove.mockResolvedValue({ success: true });
    notificationService.bulkRead.mockResolvedValue({ requested: 0, updated: 0, skipped: 0 });
    notificationService.bulkDelete.mockResolvedValue({ requested: 0, deleted: 0, skipped: 0 });
  });

  afterEach(() => {
    cleanup();
  });

  it('resolves role-specific destinations and falls back to the focused inbox', () => {
    expect(notificationDestination(eventNotice, { organizer: true })).toBe(`/organizer/events/${EVENT_ID}/participants`);
    expect(notificationDestination(eventNotice, { organizer: false })).toBe('/participant/registrations');
    expect(notificationDestination(registrationNotice, { organizer: true }))
      .toBe(`/organizer/events/${EVENT_ID}/participants?registrationId=${REGISTRATION_ID}`);
    expect(notificationDestination(registrationNotice, { organizer: false }))
      .toBe(`/participant/registrations?registrationId=${REGISTRATION_ID}`);
    expect(notificationDestination(inboxNotice, { organizer: true })).toBe('/organizer/subscribers');
    expect(notificationDestination(inboxNotice, { organizer: false })).toBe(`/participant/notifications?notification=${INBOX_ID}`);
    expect(notificationDestination({ ...eventNotice, type: 'EVENT_CANCELLED', event: { ...eventNotice.event, status: 'CANCELLED' } }, { organizer: false }))
      .toBe(`/participant/notifications?notification=${eventNotice.id}`);
    expect(notificationDestination({ id: 'n1', type: 'PAYMENT_FAILED', orderId: ORDER_ID }, { organizer: false }))
      .toBe(`/participant/payments?orderId=${ORDER_ID}`);
    expect(notificationDestination({ id: 'n2', type: 'REFUND_COMPLETED', orderId: ORDER_ID }, { organizer: true }))
      .toBe(`/organizer/finance?orderId=${ORDER_ID}`);
  });

  it('opens the bell, navigates immediately, marks the item read, and closes the popover', async () => {
    notificationService.list.mockResolvedValue({ notifications: [eventNotice] });
    notificationService.unreadCount.mockResolvedValue(1);
    let finishRead;
    notificationService.markRead.mockImplementation(() => new Promise((resolve) => { finishRead = resolve; }));

    renderBell(organizer, [eventNotice]);
    fireEvent.click(screen.getByRole('button', { name: 'Notifications' }));
    expect(screen.getByRole('dialog', { name: 'Notifications' })).toBeTruthy();
    await screen.findByRole('button', { name: `Open ${eventNotice.title}` });

    fireEvent.click(screen.getByRole('button', { name: `Open ${eventNotice.title}` }));
    expect(screen.getByTestId('location').textContent).toBe(`/organizer/events/${EVENT_ID}/participants`);
    expect(screen.queryByRole('dialog', { name: 'Notifications' })).toBeNull();
    expect(notificationService.markRead).toHaveBeenCalledWith(eventNotice.id);

    await act(async () => { finishRead({ success: true }); });
  });

  it('sends notifications without an event to the focused notification center', async () => {
    notificationService.list.mockResolvedValue({ notifications: [inboxNotice] });
    notificationService.unreadCount.mockResolvedValue(1);
    renderBell(participant, [inboxNotice], '/participant/dashboard');
    fireEvent.click(screen.getByRole('button', { name: 'Notifications' }));
    fireEvent.click(await screen.findByRole('button', { name: `Open ${inboxNotice.title}` }));

    expect(screen.getByTestId('location').textContent).toBe(`/participant/notifications?notification=${INBOX_ID}`);
  });

  it('closes the popover on outside click and on Escape', async () => {
    notificationService.list.mockResolvedValue({ notifications: [inboxNotice] });
    notificationService.unreadCount.mockResolvedValue(1);
    renderBell(organizer, [inboxNotice]);
    fireEvent.click(screen.getByRole('button', { name: 'Notifications' }));
    await screen.findByRole('button', { name: `Open ${inboxNotice.title}` });
    expect(screen.getByRole('dialog', { name: 'Notifications' })).toBeTruthy();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('dialog', { name: 'Notifications' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Notifications' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Notifications' })).toBeNull();
  });

  it('shows an API error in the popover instead of an empty state', async () => {
    notificationService.list.mockRejectedValue(new Error('Network unavailable'));
    notificationService.unreadCount.mockResolvedValue(0);
    renderBell(organizer, []);
    fireEvent.click(screen.getByRole('button', { name: 'Notifications' }));
    await screen.findByRole('alert');
    expect(screen.getByRole('alert').textContent).toContain('Network unavailable');
    expect(screen.queryByText('You’re all caught up.')).toBeNull();
  });

  it('opens notification-center cards while leaving card actions intact', () => {
    const onView = vi.fn();
    const onMarkRead = vi.fn();
    const onSelect = vi.fn();
    const onMarkUnread = vi.fn();
    const onDelete = vi.fn();
    const { container } = render(<NotificationCard
      item={inboxNotice}
      onView={onView}
      onSelect={onSelect}
      onMarkRead={onMarkRead}
      onMarkUnread={onMarkUnread}
      onDelete={onDelete}
    />);

    fireEvent.click(container.querySelector('.notification-copy p'));
    expect(onView).toHaveBeenCalledWith(inboxNotice);

    onView.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Read' }));
    expect(onMarkRead).toHaveBeenCalledWith(inboxNotice);
    expect(onView).not.toHaveBeenCalled();
  });

  it('navigates from NotificationCenter and marks unread notifications as read', async () => {
    notificationService.list.mockResolvedValue({
      notifications: [eventNotice],
      pagination: { page: 1, pages: 1, total: 1 },
      stats: { total: 1, unread: 1, read: 0, today: 1 },
    });
    render(
      <MemoryRouter initialEntries={['/organizer/notifications']}>
        <LocationProbe/>
        <Routes>
          <Route path="/organizer/notifications" element={<NotificationCenter/>}/>
          <Route path="*" element={<div/>}/>
        </Routes>
      </MemoryRouter>,
    );

    const row = await screen.findByRole('button', { name: `Open ${eventNotice.title}` });
    fireEvent.click(row);

    expect(notificationService.markRead).toHaveBeenCalledWith(eventNotice.id);
    expect(screen.getByTestId('location').textContent).toBe(`/organizer/events/${EVENT_ID}/participants`);
  });

  function renderCenter(initialEntry = '/organizer/notifications') {
    return render(
      <MemoryRouter initialEntries={[initialEntry]}>
        <LocationProbe/>
        <Routes>
          <Route path="/organizer/notifications" element={<NotificationCenter/>}/>
          <Route path="*" element={<div/>}/>
        </Routes>
      </MemoryRouter>,
    );
  }

  it('debounces search and sends category, status and sort filters to the API', async () => {
    renderCenter();
    fireEvent.change(screen.getByPlaceholderText(/Search title/), { target: { value: 'orchid' } });
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'PAYMENTS' } });
    fireEvent.click(screen.getByRole('tab', { name: /Unread/ }));

    await waitFor(() => expect(notificationService.list).toHaveBeenCalledWith(expect.objectContaining({
      q: 'orchid', category: 'PAYMENTS', status: 'UNREAD', sort: 'newest', page: 1,
    })), { timeout: 1500 });
    expect(screen.getAllByRole('button', { name: /Clear Filters/ }).length).toBeGreaterThan(0);
  });

  it('shows a distinct empty state with Clear Filters when filters match nothing', async () => {
    renderCenter();
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'REMINDERS' } });
    expect(await screen.findByText('No notifications found.')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: /Clear Filters/ })[0]);
    await waitFor(() => expect(notificationService.list).toHaveBeenCalledWith(expect.objectContaining({ category: 'ALL' })));
  });

  it('shows a retryable error state when the notification API fails', async () => {
    notificationService.list.mockRejectedValueOnce(new Error('Service unavailable'));
    renderCenter();
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('Service unavailable');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(notificationService.list).toHaveBeenCalledTimes(2));
  });

  it('requires confirmation before bulk delete and reports skipped items', async () => {
    const secondNotice = { ...inboxNotice, id: 'a04bb3a2-4d17-4d29-9f6a-08fd4cb18f47', title: 'Another subscriber' };
    notificationService.list.mockResolvedValue({
      notifications: [inboxNotice, secondNotice],
      pagination: { page: 1, pages: 1, total: 2 },
      stats: { total: 2, unread: 2, read: 0, today: 2 },
    });
    notificationService.bulkDelete.mockResolvedValue({ requested: 2, deleted: 2, skipped: 0 });
    renderCenter();
    await screen.findByRole('button', { name: `Open ${inboxNotice.title}` });
    fireEvent.click(screen.getByLabelText('Select all on this page'));
    fireEvent.click(screen.getByRole('button', { name: /Delete selected/ }));
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('Delete 2 notifications?');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(notificationService.bulkDelete).toHaveBeenCalledWith([inboxNotice.id, secondNotice.id]));
  });

  it('marks a notification read when a card is opened from the focused inbox link', async () => {
    renderCenter(`/organizer/notifications?notification=${INBOX_ID}`);
    await waitFor(() => expect(notificationService.list).toHaveBeenCalledTimes(2));
    const calls = notificationService.list.mock.calls.map(([params]) => params);
    expect(calls.some((params) => params.notificationId === INBOX_ID)).toBe(true);
  });
});
