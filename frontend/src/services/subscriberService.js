import { api } from './api';

export const subscriberService = {
  list: () => api.get('/organizer/subscribers').then((response) => response.data.data.subscribers),
};
