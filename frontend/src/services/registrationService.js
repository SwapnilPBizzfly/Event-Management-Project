import { api } from './api';

export const registrationService = {
  async mine() { return (await api.get('/registrations/my')).data.data.registrations; },
  async minePage(params = {}) { return (await api.get('/registrations/my', { params })).data.data; },
  async detail(registrationId) { return (await api.get(`/registrations/${registrationId}`)).data.data; },
  async confirmationBlob(registrationId) {
    const response = await api.get(`/registrations/${registrationId}/confirmation/pdf`, { responseType: 'blob' });
    return URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
  },
  async register(eventId, details = {}) { return (await api.post(`/registrations/${eventId}`, details)).data.data; },
  async cancel(registrationId) { return (await api.delete(`/registrations/${registrationId}`)).data.data.registration; },
};
