// @vitest-environment jsdom
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import MainNavigation from './MainNavigation';
import { ThemeProvider, useTheme } from '../../context/ThemeContext';

const mocks = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn() }));
const user = { id: 'p-1', name: 'Aarav Sharma', role: 'PARTICIPANT', isActive: true };

vi.mock('../../services/api', () => ({ api: mocks }));
vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({ user, logout: vi.fn() }),
}));
vi.mock('../common/GlobalSearch', () => ({
  default: () => <div data-testid="global-search">Search</div>,
}));
vi.mock('../notifications/NotificationBell', () => ({
  default: () => <div data-testid="notifications">Notifications</div>,
}));
vi.mock('../common/ProfileDropdown', () => ({
  default: () => <div data-testid="profile-menu">Profile</div>,
}));

function DrawerStateProbe() {
  const { sidebarDrawerOpen } = useTheme();
  return <output data-testid="drawer-state">{sidebarDrawerOpen ? 'open' : 'closed'}</output>;
}

describe('authenticated top navigation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    localStorage.setItem('token', 'test-token');
    mocks.get.mockResolvedValue({ data: { data: {} } });
    mocks.put.mockResolvedValue({ data: { data: {} } });
  });

  it('keeps the only Eventora brand in the header and uses its hamburger for the sidebar drawer', () => {
    render(
      <ThemeProvider>
        <MemoryRouter initialEntries={['/participant/dashboard']}>
          <MainNavigation/>
          <DrawerStateProbe/>
        </MemoryRouter>
      </ThemeProvider>,
    );

    const header = document.querySelector('header.nav');
    expect(within(header).getAllByRole('link', { name: 'Eventora home' })).toHaveLength(1);
    expect(within(header).getByTestId('global-search')).toBeTruthy();
    expect(within(header).getByTestId('notifications')).toBeTruthy();
    expect(within(header).getByTestId('profile-menu')).toBeTruthy();
    expect(screen.getByTestId('drawer-state').textContent).toBe('closed');

    const toggle = within(header).getByRole('button', { name: 'Open navigation menu' });
    expect(toggle.getAttribute('aria-controls')).toBe('app-sidebar');
    fireEvent.click(toggle);

    expect(within(header).getByRole('button', { name: 'Close navigation menu' }).getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByTestId('drawer-state').textContent).toBe('open');
  });
});
