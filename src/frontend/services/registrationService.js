import { api } from './api';

export const registrationService = {
  async mine() { return (await api.get('/registrations/my')).data.data.registrations; },
  async register(eventId) { return (await api.post(`/registrations/${eventId}`)).data.data.registration; },
  async cancel(registrationId) { return (await api.delete(`/registrations/${registrationId}`)).data.data.registration; },
};
