import { api } from './api';

export const eventService = {
  async list(params = {}) { return (await api.get('/events', { params })).data.data; },
  async get(id) { return (await api.get(`/events/${id}`)).data.data.event; },
  async create(input) { return (await api.post('/events', input)).data.data.event; },
  async update(id, input) { return (await api.put(`/events/${id}`, input)).data.data.event; },
  async remove(id) { return (await api.delete(`/events/${id}`)).data; },
  async cancel(id) { return (await api.patch(`/events/${id}/cancel`)).data; },
  async attendees(id, params = {}) { return (await api.get(`/events/${id}/registrations`, { params })).data.data; },
};
