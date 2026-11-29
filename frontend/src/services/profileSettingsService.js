import { api } from './api';

const data = async (request) => (await request).data.data;
const userData = async (request) => (await request).data.data.user;
const organizationData = async (request) => (await request).data.data.organization;
const payloadData = async (request) => (await request).data.data;

// Every endpoint resolves identity from the authenticated token. No caller
// supplied user id is accepted, so one account can never edit another.
export const profileSettingsService = {
  getProfile: () => userData(api.get('/profile')),
  updateProfile: (body) => userData(api.put('/profile', body)),
  getOverview: () => data(api.get('/profile/overview')),
  getPreferences: () => data(api.get('/settings/preferences')),
  updatePreferences: (body) => data(api.put('/settings/preferences', body)),
  changePassword: (body) => data(api.put('/profile/password', body)),
  // Shared compatibility shim: the legacy participant settings page exports
  // without a password; the organizer account page requires reauthentication.
  exportData: (password) => (password
    ? payloadData(api.post('/organizer/account/privacy/export', { password }))
    : data(api.get('/profile/export'))),
  getOrganization: () => organizationData(api.get('/organization')),
  updateOrganization: (body) => organizationData(api.put('/organization', body)),

  uploadPhoto: (file, onProgress) => {
    const body = new FormData();
    body.append('file', file, file.name);
    return data(api.post('/profile/photo', body, {
      onUploadProgress: (event) => {
        if (event.total) onProgress?.(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      },
    }));
  },
  removePhoto: () => data(api.delete('/profile/photo')),
  uploadLogo: (file, onProgress) => {
    const body = new FormData();
    body.append('file', file, file.name);
    return data(api.post('/organization/logo', body, {
      onUploadProgress: (event) => {
        if (event.total) onProgress?.(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      },
    }));
  },
  removeLogo: () => data(api.delete('/organization/logo')),

  // Organizer account security, sessions and privacy. Identity is always
  // resolved from the bearer token; no user id is sent from the browser.
  getSecurityOverview: () => payloadData(api.get('/organizer/account/security')),
  getSessions: async () => (await payloadData(api.get('/organizer/account/sessions'))).sessions || [],
  revokeSession: (id) => payloadData(api.delete(`/organizer/account/sessions/${encodeURIComponent(id)}`)),
  revokeOtherSessions: () => payloadData(api.delete('/organizer/account/sessions')),
  getTwoFactor: () => payloadData(api.get('/organizer/account/two-factor')),
  setupTwoFactor: (password) => payloadData(api.post('/organizer/account/two-factor/setup', { password })),
  verifyTwoFactor: (code) => payloadData(api.post('/organizer/account/two-factor/verify', { code })),
  disableTwoFactor: (body) => payloadData(api.post('/organizer/account/two-factor/disable', body)),
  regenerateRecoveryCodes: (body) => payloadData(api.post('/organizer/account/two-factor/recovery-codes', body)),
  getPrivacyOverview: () => payloadData(api.get('/organizer/account/privacy')),
  requestDataExport: (body) => payloadData(api.post('/organizer/account/privacy/export', body)),
  requestDeactivation: (body) => payloadData(api.post('/organizer/account/privacy/deactivate', body)),
  requestDeletion: (body) => payloadData(api.post('/organizer/account/privacy/delete', body)),
  logout: () => payloadData(api.post('/organizer/account/logout')),
  getNotificationPreferences: async () => (await payloadData(api.get('/organizer/account/notification-preferences'))).categories,
  updateNotificationPreferences: async (body) => (await payloadData(api.put('/organizer/account/notification-preferences', body))).categories,

  // Shared account components call these names for either role.
  listPrivacyRequests: async () => (await payloadData(api.get('/organizer/account/privacy'))).requests || [],
  deactivationRequest: (body) => payloadData(api.post('/organizer/account/privacy/deactivate', body)),
  deletionRequest: (body) => payloadData(api.post('/organizer/account/privacy/delete', body)),
  recoverTwoFactor: (body) => payloadData(api.post('/organizer/account/two-factor/recovery', body)),
};
