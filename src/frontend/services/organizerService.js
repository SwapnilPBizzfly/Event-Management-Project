import { api } from './api';

export const organizerService = {
  async dashboard() { return (await api.get('/organizer/dashboard')).data.data; },
};
