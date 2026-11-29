import { api } from './api';

// Participant-only account endpoints. Identity is always taken from the
// bearer token on the server; these helpers never send a user id.
const data = async (request) => (await request).data.data;
const pick = (key) => async (request) => (await request).data.data[key];

export const participantAccountService = {
  changePassword: (body) => data(api.put('/participant/password', body)),

  getSessions: () => pick('sessions')(api.get('/participant/sessions')),
  revokeSession: (id) => data(api.delete(`/participant/sessions/${encodeURIComponent(id)}`)),
  revokeOtherSessions: () => data(api.delete('/participant/sessions')),
  logout: () => data(api.post('/participant/logout')),

  getNotificationPreferences: () => pick('categories')(api.get('/participant/notification-preferences')),
  updateNotificationPreferences: (body) => data(api.put('/participant/notification-preferences', body)),

  getPreferences: () => data(api.get('/participant/preferences')),
  updatePreferences: (body) => data(api.put('/participant/preferences', body)),

  getTwoFactor: () => data(api.get('/participant/two-factor')),
  setupTwoFactor: (password) => data(api.post('/participant/two-factor/setup', { password })),
  verifyTwoFactor: (code) => data(api.post('/participant/two-factor/verify', { code })),
  disableTwoFactor: (body) => data(api.post('/participant/two-factor/disable', body)),
  regenerateRecoveryCodes: (body) => data(api.post('/participant/two-factor/recovery-codes', body)),
  recoverTwoFactor: (body) => data(api.post('/participant/two-factor/recovery', body)),

  exportData: (password) => data(api.post('/participant/data-export', { password })),
  deactivationRequest: (body) => data(api.post('/participant/deactivation-request', body)),
  deletionRequest: (body) => data(api.post('/participant/deletion-request', body)),
  listPrivacyRequests: () => pick('requests')(api.get('/participant/privacy-requests')),
};
