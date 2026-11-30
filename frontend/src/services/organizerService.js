import { api } from './api';

export const organizerService = {
  async dashboard(params = {}) { return (await api.get('/organizer/dashboard', { params })).data.data; },
  // Backend-owned profile data for the authenticated organizer (name, email,
  // role, isActive, hasPhoto). Falls back to the session user when unavailable.
  async profile() { return (await api.get('/profile')).data.data.user; },
  async events(params = {}) { return (await api.get('/organizer/events', { params })).data.data.events; },
  async eventsPage(params = {}) { return (await api.get('/organizer/events', { params })).data.data; },
  async history() { return (await organizerService.historyPage()).activities; },
  async historyPage(params = {}) {
    const hasParams = Boolean(params && Object.keys(params).length);
    const response = hasParams
      ? await api.get('/organizer/history', { params })
      : await api.get('/organizer/history');
    const body = response?.data ?? {};
    const payload = body.data ?? body;
    const source = Array.isArray(payload)
      ? { activities: payload, pagination: body.pagination }
      : (payload && typeof payload === 'object' ? payload : {});
    const pagination = source.pagination && typeof source.pagination === 'object' ? source.pagination : {};
    const numberOr = (value, fallback) => {
      const parsed = Number(value);
      return value === undefined || value === null || value === '' || !Number.isFinite(parsed) ? fallback : parsed;
    };
    return {
      activities: Array.isArray(source.activities) ? source.activities : [],
      pagination: {
        page: numberOr(pagination.page, 1),
        limit: numberOr(pagination.limit, 20),
        total: numberOr(pagination.total, 0),
        totalPages: numberOr(pagination.totalPages, 0),
      },
    };
  },
  async feedback() { return (await api.get('/organizer/feedback')).data.data.feedback; },
  async participants(params = {}) { return (await api.get('/organizer/participants', { params })).data.data; },
  async participantsExport(params = {}) {
    const response = await api.get('/organizer/participants/export', { params, responseType: 'blob' });
    return URL.createObjectURL(new Blob([response.data], { type: 'text/csv;charset=utf-8' }));
  },
  async collectVenuePayment(registrationId) { return (await api.post(`/organizer/participants/${registrationId}/payments/collect`)).data.data.registration; },
  async payments(params = {}) { return (await api.get('/organizer/payments', { params })).data.data.payments; },
  async setAttendance(eventId, registrationId, attendance) { return (await api.patch(`/organizer/events/${eventId}/attendance/${registrationId}`, { attendance })).data.data.registration; },
};
