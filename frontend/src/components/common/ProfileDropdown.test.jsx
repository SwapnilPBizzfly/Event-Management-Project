// @vitest-environment jsdom
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ProfileDropdown from './ProfileDropdown';

const mocks = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock('../../services/api', () => ({ api: { get: mocks.get } }));

const baseUser = {
  id: 'user-id', role: 'PARTICIPANT', name: 'Pat Participant', email: 'pat@example.test',
};

function renderDropdown(user, open = false) {
  return render(
    <MemoryRouter>
      <ProfileDropdown
        user={user}
        roleLabel="Participant"
        open={open}
        onOpenChange={vi.fn()}
        onSignOut={vi.fn()}
      />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  URL.createObjectURL = vi.fn(() => 'blob:avatar');
  URL.revokeObjectURL = vi.fn();
  mocks.get.mockResolvedValue({ data: new Blob(['image'], { type: 'image/png' }) });
});

describe('ProfileDropdown avatar', () => {
  it('loads and displays the private avatar when the account has a photo', async () => {
    const { container } = renderDropdown({ ...baseUser, hasPhoto: true }, true);
    await waitFor(() => expect(mocks.get).toHaveBeenCalledWith('/profile/photo', { responseType: 'blob' }));
    await waitFor(() => expect(container.querySelector('.profile-menu-trigger img')).toBeTruthy());
    expect(container.querySelector('.profile-menu-trigger img').getAttribute('src')).toBe('blob:avatar');
    expect(container.querySelectorAll('.avatar img').length).toBe(2);
  });

  it('does not request a photo when none is uploaded', () => {
    renderDropdown({ ...baseUser, hasPhoto: false });
    expect(mocks.get).not.toHaveBeenCalled();
    expect(screen.getByText('P')).toBeTruthy();
  });
});
