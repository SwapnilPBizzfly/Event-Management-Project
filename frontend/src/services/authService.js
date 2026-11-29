import { api } from './api';

export const authService = {
  async register(input) { return (await api.post('/auth/register', input)).data.data; },
  async registerOrganizer(input) { return (await api.post('/auth/register-organizer', input)).data.data; },
  async login(input) { return (await api.post('/auth/login', input)).data.data; },
  async verifyTwoFactor(challengeToken, code) {
    return (await api.post('/auth/two-factor/verify', { challengeToken, code })).data.data;
  },
  async me() { return (await api.get('/auth/me')).data.data.user; },
};
