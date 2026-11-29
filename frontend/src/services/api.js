import axios from 'axios';

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:8080/api',
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const payload = error.response?.data || {};
    const requestUrl = String(error.config?.url || '');
    const isPaymentList = requestUrl.includes('/payments/orders');
    const messages = {
      400: 'Please check the information and try again.',
      401: 'Your session has expired. Please log in again.',
      403: 'You do not have permission to view these payments.',
      404: 'We could not find the requested payments.',
      500: 'Unable to load your payments right now. Please try again.',
    };
    const fallback = error.request && !error.response
      ? (isPaymentList ? 'Unable to load your payments. Check your connection and try again.' : 'Unable to reach the server. Check your connection and try again.')
      : (isPaymentList ? 'Unable to load your payments. Please try again.' : 'Something went wrong. Please try again.');
    const message = payload.message || messages[status] || fallback;
    const fields = {};
    (payload.errors || []).forEach((issue) => {
      const field = Array.isArray(issue.path) ? issue.path[0] : issue.path;
      if (field && !fields[field]) fields[field] = issue.message || message;
    });
    return Promise.reject(Object.assign(new Error(message), { status, code: payload.code, fields, issues: payload.errors, payload }));
  },
);
