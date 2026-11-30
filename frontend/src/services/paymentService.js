import { api } from './api';

const data = async (request) => (await request).data.data;

// Protected downloads and QR images must be fetched with the bearer token.
// Plain <a href>/<img src> URLs would omit it and fail authentication.
async function protectedBlob(path) {
  const response = await api.get(path, { responseType: 'blob' });
  return URL.createObjectURL(new Blob([response.data], { type: response.headers['content-type'] || 'application/octet-stream' }));
}

export function downloadBlob(url, filename) {
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Downloads need error handling: a protected blob request can fail with 401 or
// a backend error, and an unhandled rejection would otherwise break the page.
export async function safeDownload(request, filename, onError) {
  try {
    downloadBlob(await request(), filename);
    return true;
  } catch (error) {
    if (onError) onError(error.message || 'Download failed.');
    return false;
  }
}

export const paymentService = {
  gatewayConfig: () => data(api.get('/payments/config')),
  tickets: (eventId) => data(api.get(`/tickets/events/${eventId}`)),
  ticket: (ticketId) => data(api.get(`/tickets/${ticketId}`)),
  organizerTickets: (eventId) => data(api.get(`/tickets/organizer/events/${eventId}`)),
  createTicket: (eventId, input) => data(api.post(`/tickets/organizer/events/${eventId}`, input)),
  createTicketForEvent: (input) => data(api.post('/tickets', input)),
  updateTicket: (eventId, ticketId, input) => data(api.put(`/tickets/organizer/events/${eventId}/${ticketId}`, input)),
  updateTicketById: (ticketId, input) => data(api.put(`/tickets/${ticketId}`, input)),
  deleteTicket: (eventId, ticketId) => data(api.delete(`/tickets/organizer/events/${eventId}/${ticketId}`)),
  deleteTicketById: (ticketId) => data(api.delete(`/tickets/${ticketId}`)),
  setTicketStatus: (ticketId, status) => data(api.patch(`/tickets/${ticketId}/status`, { status })),
  createOrder: (input) => data(api.post('/payments/orders', input)),
  verify: (input) => data(api.post('/payments/verify', input)),
  failure: (orderId, input) => data(api.post(`/payments/${orderId}/failure`, input)),
  cancelOrder: (orderId) => data(api.post(`/payments/${orderId}/cancel`)),
  orders: (params = {}) => data(api.get('/payments/orders', { params })),
  order: (orderId) => data(api.get(`/payments/orders/${orderId}`)),
  ticketsMine: () => data(api.get('/payments/tickets')),
  documents: () => data(api.get('/payments/documents')),
  documentBlob: (id, format = 'pdf') => protectedBlob(`/payments/documents/${id}/${format}`),
  ticketQrBlob: (id) => protectedBlob(`/payments/tickets/${id}/qr`),
  ticketPdfBlob: (id) => protectedBlob(`/payments/tickets/${id}/pdf`),
  verifyTicket: (token) => data(api.post('/payments/tickets/verify', { token })),
  requestRefund: (input) => data(api.post('/payments/refunds', input)),
  pendingRefunds: () => data(api.get('/payments/refunds/pending')),
  processRefund: (id) => data(api.post(`/payments/refunds/${id}/process`)),
  rejectRefund: (id) => data(api.post(`/payments/refunds/${id}/reject`)),
  organizerAnalytics: () => data(api.get('/payments/organizer/analytics')),
  organizerOrders: (params = {}) => data(api.get('/payments/organizer/orders', { params })),
  organizerOrder: (orderId) => data(api.get(`/payments/organizer/orders/${orderId}`)),
  organizerPayments: (params = {}) => data(api.get('/payments/organizer/payments', { params })),
  organizerRefunds: (params = {}) => data(api.get('/payments/organizer/refunds', { params })),
  organizerExportBlob: async (params = {}) => {
    const response = await api.get('/payments/organizer/export', { params, responseType: 'blob' });
    return URL.createObjectURL(new Blob([response.data], { type: response.headers['content-type'] || 'text/csv' }));
  },
};

// Browser-safe Razorpay checkout loader. Card data is entered inside the
// provider's iframe and is never available to this application.
export function loadRazorpayCheckout() {
  if (typeof window === 'undefined') return Promise.reject(new Error('Checkout is available in a browser only.'));
  if (window.Razorpay) return Promise.resolve(window.Razorpay);
  if (document.querySelector('script[data-razorpay-checkout]')) {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(new Error('Payment checkout did not load. Check your connection and try again.')),
        10000,
      );
      const poll = () => {
        if (window.Razorpay) { clearTimeout(timeout); resolve(window.Razorpay); return; }
        setTimeout(poll, 50);
      };
      poll();
    });
  }
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.dataset.razorpayCheckout = 'true';
    script.onload = () => (window.Razorpay
      ? resolve(window.Razorpay)
      : reject(new Error('Payment checkout is unavailable. Please try again later.')));
    script.onerror = () => reject(new Error('Payment checkout could not be loaded. Check your connection and try again.'));
    document.body.appendChild(script);
  });
}
