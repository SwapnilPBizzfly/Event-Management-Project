import { api } from './api';

export const feedbackService = {
  async submit(payload) {
    return (await api.post('/feedback', payload)).data.data.feedback;
  },
};
