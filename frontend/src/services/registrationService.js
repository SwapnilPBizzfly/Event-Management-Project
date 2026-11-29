import { api } from './api';

export const registrationService = {
  async mine() { return (await api.get('/registrations/my')).data.data.registrations; },
  async minePage(params = {}) { return (await api.get('/registrations/my', { params })).data.data; },
  async register(eventId, details = {}) { return (await api.post(`/registrations/${eventId}`, details)).data.data.registration; },
  async cancel(registrationId) { return (await api.delete(`/registrations/${registrationId}`)).data.data.registration; },
};
