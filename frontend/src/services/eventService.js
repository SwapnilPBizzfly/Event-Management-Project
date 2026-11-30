import { api } from './api';

export const eventService = {
  async list(params = {}) { return (await api.get('/events', { params })).data.data; },
  async get(id) { return (await api.get(`/events/${id}`)).data.data.event; },
  async availability(id) { return (await api.get(`/events/${id}/availability`)).data.data.availability; },
  async create(input) { return (await api.post('/events', input)).data.data.event; },
  async update(id, input) { return (await api.put(`/events/${id}`, input)).data.data.event; },
  async remove(id) { return (await api.delete(`/events/${id}`)).data; },
  async cancel(id) { return (await api.patch(`/events/${id}/cancel`)).data; },
  async attendees(id, params = {}) { return (await api.get(`/events/${id}/registrations`, { params })).data.data; },

  // Full Create Event wizard endpoints. FormData is passed through untouched
  // so Axios can set the multipart boundary automatically.
  async createDetailed(payload) { return (await api.post('/organizer/events', payload)).data.data.event; },
  async getDetailed(id) { return (await api.get(`/organizer/events/${id}`)).data.data.event; },
  async updateDetailed(id, payload) { return (await api.put(`/organizer/events/${id}`, payload)).data.data.event; },
  async removeDetailed(id) { return (await api.delete(`/organizer/events/${id}`)).data; },
  publicImageUrl(id) { return `${api.defaults.baseURL}/events/${id}/image`; },
};
