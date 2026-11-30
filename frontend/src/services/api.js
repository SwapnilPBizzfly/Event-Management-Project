import axios from 'axios';

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:8080/api',
  timeout: 15000,
});

// Absolute origin of the API, used to resolve asset URLs that the backend may
// still return as root-relative paths. It never falls back to a hardcoded host.
export const apiOrigin = (() => {
  const fallback = typeof window === 'undefined' ? '' : window.location.origin;
  try {
    return new URL(api.defaults.baseURL || '/api', fallback || 'http://localhost').origin;
  } catch {
    return fallback;
  }
})();

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => {
    // Successful mutations are broadcast so open dashboards can refresh their
    // numbers without a manual reload or duplicate polling requests.
    const method = String(response.config?.method || '').toUpperCase();
    const url = String(response.config?.url || '');
    if (typeof window !== 'undefined' && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) && /events|registrations|payments/.test(url)) {
      window.dispatchEvent(new CustomEvent('eventora:data-changed', { detail: { method, url } }));
    }
    return response;
  },
  (error) => {
    const status = error.response?.status;
    const payload = error.response?.data || {};
    const requestUrl = String(error.config?.url || '').split('?')[0];
    const isPaymentRequest = requestUrl.includes('/payments');
    const messages = {
      400: 'Please check the information and try again.',
      401: 'Your session has expired. Please log in again.',
      403: isPaymentRequest
        ? 'You do not have permission to view these payments.'
        : 'You do not have permission to perform this action.',
      404: isPaymentRequest ? 'We could not find the requested payments.' : 'We could not find the requested information.',
      409: 'This action conflicts with the current state. Please refresh and try again.',
      422: 'Please check the information and try again.',
      429: 'Too many requests. Please try again shortly.',
      500: isPaymentRequest ? 'Unable to load your payments right now. Please try again.' : 'The server could not complete this request. Please try again.',
      502: 'The server is temporarily unavailable. Please try again.',
      503: 'This service is temporarily unavailable. Please try again.',
      504: 'The server took too long to respond. Please try again.',
    };
    const fallback = error.request && !error.response
      ? (isPaymentRequest
        ? 'Unable to load payment information. Check your connection and try again.'
        : 'Unable to reach the server. Check your connection and try again.')
      : (isPaymentRequest
        ? 'Unable to load payment information. Please try again.'
        : 'Something went wrong. Please try again.');
    const message = (typeof payload.message === 'string' && payload.message ? payload.message : '')
      || messages[status] || fallback;
    const fields = {};
    (payload.errors || []).forEach((issue) => {
      const field = Array.isArray(issue.path) ? issue.path[0] : issue.path;
      if (field && !fields[field]) fields[field] = issue.message || message;
    });
    return Promise.reject(Object.assign(new Error(message), { status, code: payload.code, fields, issues: payload.errors, payload }));
  },
);
