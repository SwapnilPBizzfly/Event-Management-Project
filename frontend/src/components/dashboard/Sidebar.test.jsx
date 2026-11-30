// @vitest-environment jsdom
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ThemeProvider, useTheme } from '../../context/ThemeContext';
import Sidebar from './Sidebar';
import DashboardLayout from './DashboardLayout';
import { SIDEBAR_STORAGE_KEY } from '../navigation/navConfig';

const participant = { id: 'p-1', name: 'Aarav Sharma', role: 'PARTICIPANT', isActive: true };
const organizer = { id: 'o-1', name: 'Meera Iyer', role: 'ORGANIZER', isActive: true };

let currentUser = participant;
const logout = vi.fn();

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({ user: currentUser, logout }),
}));

function renderSidebar({ path = '/participant/dashboard', collapsed = false, onClose = vi.fn(), onToggle = vi.fn() } = {}) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Sidebar collapsed={collapsed} onClose={onClose} onToggle={onToggle}/>
    </MemoryRouter>,
  );
}

function setViewport(matches) {
  window.matchMedia = vi.fn().mockImplementation((query) => ({
    matches,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

describe('dashboard sidebar', () => {
  beforeEach(() => {
    currentUser = participant;
    logout.mockClear();
    setViewport(false);
    localStorage.clear();
  });

  it('renders only the collapse control in the sidebar header', () => {
    const { container } = renderSidebar();
    const sidebar = container.querySelector('#app-sidebar');

    expect(within(sidebar).queryByRole('link', { name: 'Eventora home' })).toBeNull();
    expect(sidebar.querySelector('.app-sidebar-brand-slot, .brand')).toBeNull();
    expect(sidebar.querySelector('.app-sidebar-collapse-btn')).toBeTruthy();
    expect(sidebar.querySelector('.app-sidebar-account, .app-sidebar-avatar')).toBeNull();
    expect(within(sidebar).queryByText('Participant workspace')).toBeNull();
    expect(within(sidebar).queryByText(participant.name)).toBeNull();
  });

  it('renders one Account & Settings row alongside Notifications and Log out', () => {
    const { container } = renderSidebar();
    const rows = [...container.querySelectorAll('#app-sidebar li.app-sidebar-item')];
    const rowFor = (label) => rows.find((row) => row.textContent.trim() === label);

    const notifications = screen.getByRole('link', { name: 'Notifications' });
    const account = screen.getByRole('link', { name: 'Account & Settings' });
    const signOut = screen.getByRole('button', { name: 'Log out' });

    for (const item of [notifications, account, signOut]) {
      const row = item.closest('li.app-sidebar-item');
      expect(row).toBeTruthy();
      expect(row.parentElement.classList.contains('app-sidebar-list')).toBe(true);
      expect(item.classList.contains('app-sidebar-link')).toBe(true);
      expect(item.querySelector('.app-sidebar-link-icon')).toBeTruthy();
      expect(item.querySelector('.app-sidebar-link-label').textContent).toBe(
        item === account ? 'Account & Settings' : item.textContent.trim(),
      );
    }

    expect(account.querySelector('.app-sidebar-link-subtitle').textContent).toContain('Profile');
    expect(account.getAttribute('href')).toBe('/participant/account');
    expect(screen.queryByRole('link', { name: 'Profile' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Settings' })).toBeNull();
    expect(rowFor('Notifications')).not.toBe(rowFor('Account & Settings'));
    expect(rowFor('Account & Settings')).not.toBe(rowFor('Log out'));
  });

  it('keeps the active indicator on the unified account row', () => {
    const { container } = renderSidebar({ path: '/participant/account?section=security' });
    const account = screen.getByRole('link', { name: 'Account & Settings' });

    expect(account.classList.contains('is-active')).toBe(true);
    expect(account.querySelector('.app-sidebar-active-indicator')).toBeTruthy();
    expect(container.querySelectorAll('#app-sidebar .app-sidebar-active-indicator')).toHaveLength(1);
  });

  it('keeps every row accessible in the collapsed state and toggles expansion', () => {
    const onToggle = vi.fn();
    const { container } = renderSidebar({ collapsed: true, onToggle });

    expect(container.querySelector('#app-sidebar').classList.contains('is-collapsed')).toBe(true);
    for (const label of ['Notifications', 'Account & Settings', 'Log out']) {
      expect(screen.getByRole('tooltip', { name: label })).toBeTruthy();
    }
    expect(screen.getByRole('link', { name: 'Notifications' }).getAttribute('aria-label')).toBe('Notifications');

    fireEvent.click(screen.getByRole('button', { name: 'Expand sidebar' }));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('uses the requested organizer hierarchy with a shared Account section', () => {
    currentUser = organizer;
    renderSidebar({ path: '/organizer/notifications' });

    const sectionFor = (label) => screen.getByRole('link', { name: label }).closest('section');
    expect(sectionFor('Notifications').getAttribute('aria-label')).toBe('Activity');
    expect(sectionFor('Feedback').getAttribute('aria-label')).toBe('Activity');
    expect(sectionFor('Payments & Orders').getAttribute('aria-label')).toBe('Finance');
    expect(sectionFor('Account & Settings').getAttribute('aria-label')).toBe('Account');
    expect(document.querySelectorAll('.app-sidebar-footer-link')).toHaveLength(2);
    expect(document.querySelector('#app-sidebar .brand')).toBeNull();
  });

  it('supports collapse persistence and an independent mobile drawer', () => {
    function DrawerProbe() {
      const { setSidebarDrawerOpen } = useTheme();
      return <button type="button" onClick={() => setSidebarDrawerOpen(true)}>Open drawer</button>;
    }

    render(
      <ThemeProvider>
        <MemoryRouter initialEntries={['/participant/dashboard']}>
          <DrawerProbe/>
          <Routes>
            <Route path="/participant/dashboard" element={<DashboardLayout/>}/>
          </Routes>
        </MemoryRouter>
      </ThemeProvider>,
    );

    expect(document.querySelector('.dashboard-mobile-bar')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }));
    expect(localStorage.getItem(SIDEBAR_STORAGE_KEY)).toBe('1');
    expect(document.querySelector('#app-sidebar').classList.contains('is-collapsed')).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Open drawer' }));
    expect(document.querySelector('#app-sidebar').classList.contains('is-open')).toBe(true);
    expect(document.querySelector('.dashboard-scrim')).toBeTruthy();
  });

  it.each([
    [
      participant,
      '/participant/dashboard',
      'Participant workspace',
      ['Overview', 'Events', 'Finance', 'Activity', 'Account'],
      ['Dashboard', 'Browse Events', 'My Registrations', 'My Tickets', 'Payments', 'Notifications', 'Account & Settings', 'Log out'],
    ],
    [
      organizer,
      '/organizer/dashboard',
      'Organizer workspace',
      ['Overview', 'Event Management', 'Finance', 'Activity', 'Account'],
      ['Dashboard', 'Events', 'Create Event', 'Participants', 'Ticket Types', 'Ticket Check-in', 'Payments & Orders', 'History', 'Notifications', 'Feedback', 'Account & Settings', 'Log out'],
    ],
  ])('uses the same card-free sidebar sections for %s', (account, path, workspace, headings, links) => {
    currentUser = account;
    const { container } = renderSidebar({ path });
    const sidebar = container.querySelector('#app-sidebar');

    expect([...sidebar.children].map((child) => child.className.split(' ')[0])).toEqual([
      'app-sidebar-header',
      'app-sidebar-nav',
      'app-sidebar-footer',
    ]);
    expect(sidebar.querySelector('.app-sidebar-account, .app-sidebar-avatar')).toBeNull();
    expect(within(sidebar).queryByText(account.name)).toBeNull();
    expect(within(sidebar).queryByText(workspace)).toBeNull();
    expect([...sidebar.querySelectorAll('.app-sidebar-group-label')].map((label) => label.textContent)).toEqual(headings);
    expect([...sidebar.querySelectorAll('.app-sidebar-link-label')].map((label) => label.textContent)).toEqual(links);
  });

  it('preserves the section structure in the collapsed drawer state', () => {
    const { container } = renderSidebar({ collapsed: true });
    const sidebar = container.querySelector('#app-sidebar');

    expect(sidebar.querySelector('.app-sidebar-header')).toBeTruthy();
    expect(sidebar.querySelector('.app-sidebar-account, .app-sidebar-avatar')).toBeNull();
    expect(sidebar.querySelector('.app-sidebar-nav')).toBeTruthy();
    expect(sidebar.querySelector('.app-sidebar-footer')).toBeTruthy();
    expect(sidebar.querySelector('.app-sidebar-header .app-sidebar-collapse-btn')).toBeTruthy();
  });
});
