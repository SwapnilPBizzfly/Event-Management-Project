import { api } from './api';

export const notificationService = {
  list: (params = {}) => api.get('/notifications', { params }).then((response) => response.data.data),
  unreadCount: () => api.get('/notifications/unread-count').then((response) => response.data.data.count),
  markRead: (id) => api.patch(`/notifications/${id}/read`),
  markUnread: (id) => api.patch(`/notifications/${id}/unread`),
  markAllRead: () => api.patch('/notifications/read-all'),
  remove: (id) => api.delete(`/notifications/${id}`),
  bulkRead: (ids) => api.post('/notifications/bulk-read', { ids }),
  bulkDelete: (ids) => api.delete('/notifications/bulk-delete', { data: { ids } }),
};
