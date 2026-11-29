import { api } from './api';

export const organizerService = {
  async dashboard() { return (await api.get('/organizer/dashboard')).data.data; },
  // Backend-owned profile data for the authenticated organizer (name, email,
  // role, isActive, hasPhoto). Falls back to the session user when unavailable.
  async profile() { return (await api.get('/profile')).data.data.user; },
  async events(params = {}) { return (await api.get('/organizer/events', { params })).data.data.events; },
  async eventsPage(params = {}) { return (await api.get('/organizer/events', { params })).data.data; },
  async history() { return (await api.get('/organizer/history')).data.data.activities; },
  async historyPage(params = {}) { return (await api.get('/organizer/history', { params })).data.data; },
  async feedback() { return (await api.get('/organizer/feedback')).data.data.feedback; },
  async setAttendance(eventId, registrationId, attendance) { return (await api.patch(`/organizer/events/${eventId}/attendance/${registrationId}`, { attendance })).data.data.registration; },
};
