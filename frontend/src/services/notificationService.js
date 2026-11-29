import { api } from './api';

// Identical list requests can be issued by the page, the bell and a refresh
// event in the same tick. Share the in-flight promise so the API is only hit
// once for a given set of filters.
const inFlight = new Map();

function cacheKey(params) {
  return Object.keys(params).sort().map((key) => `${key}=${params[key] ?? ''}`).join('&');
}

export const notificationService = {
  list: (params = {}) => {
    const key = cacheKey(params);
    if (inFlight.has(key)) return inFlight.get(key);
    const request = api.get('/notifications', { params })
      .then((response) => response.data.data)
      .finally(() => inFlight.delete(key));
    inFlight.set(key, request);
    return request;
  },
  unreadCount: () => api.get('/notifications/unread-count').then((response) => response.data.data.count),
  markRead: (id) => api.patch(`/notifications/${id}/read`),
  markUnread: (id) => api.patch(`/notifications/${id}/unread`),
  markAllRead: () => api.patch('/notifications/read-all'),
  remove: (id) => api.delete(`/notifications/${id}`),
  bulkRead: (ids) => api.post('/notifications/bulk-read', { ids }).then((response) => response.data.data),
  bulkDelete: (ids) => api.delete('/notifications/bulk-delete', { data: { ids } }).then((response) => response.data.data),
};
