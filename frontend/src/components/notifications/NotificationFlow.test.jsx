// @vitest-environment jsdom
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import NotificationBell from './NotificationBell';
import NotificationCard from './NotificationCard';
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

const EVENT_ID = '2f6ec622-e1e0-4bc5-adc0-747d055f1b51';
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
    notificationService.markRead.mockResolvedValue({ success: true });
    notificationService.markAllRead.mockResolvedValue({ success: true });
  });

  it('resolves role-specific destinations and falls back to the focused inbox', () => {
    expect(notificationDestination(eventNotice, { organizer: true })).toBe(`/organizer/events/${EVENT_ID}/participants`);
    expect(notificationDestination(eventNotice, { organizer: false })).toBe(`/participant/events/${EVENT_ID}`);
    expect(notificationDestination(inboxNotice, { organizer: false })).toBe(`/participant/notifications?notification=${INBOX_ID}`);
    expect(notificationDestination({ ...eventNotice, event: { ...eventNotice.event, status: 'CANCELLED' } }, { organizer: false }))
      .toBe(`/participant/notifications?notification=${eventNotice.id}`);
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
});
