import { api } from './api';

const data = async (request) => (await request).data.data;
const userData = async (request) => (await request).data.data.user;
const organizationData = async (request) => (await request).data.data.organization;

// Every endpoint resolves identity from the authenticated token. No caller
// supplied user id is accepted, so one account can never edit another.
export const profileSettingsService = {
  getProfile: () => userData(api.get('/profile')),
  updateProfile: (body) => userData(api.put('/profile', body)),
  getOverview: () => data(api.get('/profile/overview')),
  getPreferences: () => data(api.get('/settings/preferences')),
  updatePreferences: (body) => data(api.put('/settings/preferences', body)),
  changePassword: (body) => data(api.put('/profile/password', body)),
  exportData: () => data(api.get('/profile/export')),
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
};
