// @vitest-environment jsdom
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ThemeProvider, useTheme } from './ThemeContext';

const mocks = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn() }));

vi.mock('../services/api', () => ({
  api: { get: mocks.get, put: mocks.put },
}));
vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'account-user' } }),
}));

function CollapseProbe() {
  const { sidebarCollapsed, setSidebarCollapsed } = useTheme();
  return <button type="button" onClick={() => setSidebarCollapsed(!sidebarCollapsed)}>Toggle sidebar</button>;
}

describe('ThemeContext sidebar preferences', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    localStorage.setItem('token', 'test-token');
    mocks.get.mockResolvedValue({ data: { data: { theme: 'dark', sidebarCollapsed: false } } });
    mocks.put.mockResolvedValue({ data: { data: {} } });
  });

  it('loads the server preference and writes sidebar collapse changes back to the account', async () => {
    render(<ThemeProvider><CollapseProbe/></ThemeProvider>);

    await waitFor(() => expect(mocks.get).toHaveBeenCalledWith('/settings/preferences'));
    fireEvent.click(screen.getByRole('button', { name: 'Toggle sidebar' }));

    await waitFor(() => expect(mocks.put).toHaveBeenCalledWith('/settings/preferences', { sidebarCollapsed: true }));
    expect(localStorage.getItem('eventora.sidebar.collapsed')).toBe('1');
  });
});
