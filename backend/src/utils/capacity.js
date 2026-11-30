'use strict';

// A registration can reserve more than one seat (a multi-ticket order), and
// only these payment states actually hold a seat. Keep every capacity display
// and validation on the same definition as the transactional registration
// check so the UI never disagrees with the server.
const ACTIVE_PAYMENT_STATUSES = new Set(['NOT_REQUIRED', 'PENDING', 'PAID']);

function activeSeats(registrations = []) {
  return registrations.reduce((total, registration) => {
    if (registration.status && registration.status !== 'REGISTERED') return total;
    if (registration.paymentStatus && !ACTIVE_PAYMENT_STATUSES.has(registration.paymentStatus)) return total;
    const quantity = Number(registration.order?.quantity ?? registration.quantity ?? 1);
    return total + (Number.isFinite(quantity) && quantity > 0 ? quantity : 1);
  }, 0);
}

function availableSeats(capacity, registrations) {
  return Math.max(0, Number(capacity || 0) - activeSeats(registrations));
}

module.exports = { ACTIVE_PAYMENT_STATUSES, activeSeats, availableSeats };
