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
    const messages = {
      400: 'Please check the information and try again.',
      401: 'Please log in to continue.',
      403: 'You do not have permission to do that.',
      404: 'We could not find that item.',
      409: 'This change conflicts with the current event or registration state.',
      500: 'The service could not complete your request. Please try again later.',
    };
    const payload = error.response?.data || {};
    const message = payload.message || messages[status] || 'Something went wrong. Please try again.';
    const fields = {};
    (payload.errors || []).forEach((issue) => {
      const field = Array.isArray(issue.path) ? issue.path[0] : issue.path;
      if (field && !fields[field]) fields[field] = issue.message || message;
    });
    return Promise.reject(Object.assign(new Error(message), { status, code: payload.code, fields, issues: payload.errors }));
  },
);
