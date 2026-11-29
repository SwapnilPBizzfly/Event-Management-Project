// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { participantAccountService } from './participantAccountService';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  put: vi.fn(),
  post: vi.fn(),
  del: vi.fn(),
}));

vi.mock('./api', () => ({
  api: { get: mocks.get, put: mocks.put, post: mocks.post, delete: mocks.del },
}));

const envelope = (data) => ({ data: { data } });

beforeEach(() => {
  vi.clearAllMocks();
});

describe('participantAccountService', () => {
  it('uses participant-only endpoints and unwraps response envelopes', async () => {
    mocks.get.mockResolvedValueOnce(envelope({ sessions: [{ id: 's-1' }] }));
    mocks.put
      .mockResolvedValueOnce(envelope({ language: 'hi' }))
      .mockResolvedValueOnce(envelope({ message: 'Saved.' }));
    mocks.post.mockResolvedValueOnce(envelope({ message: 'Saved.' }));
    mocks.del.mockResolvedValueOnce(envelope({ revokedCount: 2 }));

    await expect(participantAccountService.getSessions()).resolves.toEqual([{ id: 's-1' }]);
    expect(mocks.get).toHaveBeenCalledWith('/participant/sessions');

    await expect(participantAccountService.updatePreferences({ language: 'hi' })).resolves.toEqual({ language: 'hi' });
    expect(mocks.put).toHaveBeenCalledWith('/participant/preferences', { language: 'hi' });

    await expect(participantAccountService.changePassword({ currentPassword: 'a', newPassword: 'b' }))
      .resolves.toEqual({ message: 'Saved.' });
    expect(mocks.put).toHaveBeenCalledWith('/participant/password', { currentPassword: 'a', newPassword: 'b' });

    await expect(participantAccountService.revokeOtherSessions()).resolves.toEqual({ revokedCount: 2 });
    expect(mocks.del).toHaveBeenCalledWith('/participant/sessions');
  });

  it('encodes session ids and never sends a caller-supplied user id', async () => {
    mocks.del.mockResolvedValue(envelope({ message: 'Signed out.' }));
    mocks.post.mockResolvedValue(envelope({ requests: [] }));

    await participantAccountService.revokeSession('abc/123');
    expect(mocks.del).toHaveBeenCalledWith('/participant/sessions/abc%2F123');

    await participantAccountService.exportData('StrongPass123!');
    expect(mocks.post).toHaveBeenCalledWith('/participant/data-export', { password: 'StrongPass123!' });

    for (const call of [...mocks.del.mock.calls, ...mocks.post.mock.calls]) {
      expect(JSON.stringify(call)).not.toContain('userId');
    }
  });
});
