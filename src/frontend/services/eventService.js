import { api } from './api';

export const eventService = {
  async list(params = {}) { return (await api.get('/events', { params })).data.data; },
  async get(id) { return (await api.get(`/events/${id}`)).data.data.event; },
  async create(input) { return (await api.post('/events', input)).data.data.event; },
  async update(id, input) { return (await api.put(`/events/${id}`, input)).data.data.event; },
  async remove(id) { return (await api.delete(`/events/${id}`)).data; },
  async attendees(id) { return (await api.get(`/events/${id}/registrations`)).data.data; },
};
