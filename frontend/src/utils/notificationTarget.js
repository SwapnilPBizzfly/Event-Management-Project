const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const REGISTRATION_TYPES = new Set(['REGISTRATION', 'REGISTRATION_CANCELLED', 'ATTENDANCE_UPDATE']);
const SUBSCRIPTION_TYPES = new Set(['SUBSCRIPTION', 'SUBSCRIPTION_CANCELLED']);
const PAYMENT_TYPES = new Set(['PAYMENT_SUCCESS', 'PAYMENT_FAILED', 'PAYMENT_PENDING', 'REFUND_INITIATED', 'REFUND_COMPLETED', 'REFUND_REJECTED']);

export function isNotificationRead(item) {
  return Boolean(item?.isRead ?? item?.readAt);
}

function isUuid(value) {
  return UUID.test(String(value || ''));
}

function withQuery(path, key, value) {
  return isUuid(value) ? `${path}?${key}=${encodeURIComponent(value)}` : path;
}

function paymentsPath(item, organizer) {
  if (organizer) return withQuery('/organizer/finance', 'orderId', item?.orderId || item?.order?.id);
  return withQuery('/participant/payments', 'orderId', item?.orderId || item?.order?.id);
}

function registrationPath(item, organizer) {
  const eventId = item?.event?.id || item?.eventId;
  const registrationId = item?.registration?.id || item?.registrationId;
  if (organizer) {
    const path = isUuid(eventId) ? `/organizer/events/${eventId}/participants` : '/organizer/participants';
    return withQuery(path, 'registrationId', registrationId);
  }
  return withQuery('/participant/registrations', 'registrationId', registrationId);
}

/**
 * Resolve a notification to a real, role-appropriate destination using the
 * entity IDs stored on the notification. Missing or deleted entities fall back
 * to the notification inbox, focused on the exact record.
 */
export function notificationDestination(item, { organizer = false, basePath } = {}) {
  const inbox = basePath || (organizer ? '/organizer/notifications' : '/participant/notifications');
  if (!item) return inbox;

  const type = String(item.type || '').toUpperCase();
  const eventId = item.event?.id || item.eventId;
  const eventStatus = String(item.event?.status || '').toUpperCase();
  const eventDeleted = Object.prototype.hasOwnProperty.call(item, 'event') && item.event == null && Boolean(item.eventId);
  const eventUnavailable = eventDeleted || (!organizer && (eventStatus === 'CANCELLED' || type === 'EVENT_CANCELLED'));

  const focusedInbox = () => (item.id ? `${inbox}?notification=${encodeURIComponent(item.id)}` : inbox);
  if (REGISTRATION_TYPES.has(type)) return registrationPath(item, organizer);
  // Organizers have a subscriber audience; participants only have the inbox
  // record, which must stay focused so the source notice remains visible.
  if (SUBSCRIPTION_TYPES.has(type)) return organizer ? '/organizer/subscribers' : focusedInbox();
  if (PAYMENT_TYPES.has(type) || item.orderId || item.order?.id) return paymentsPath(item, organizer);

  if (isUuid(eventId) && !eventUnavailable) {
    return organizer ? `/organizer/events/${eventId}` : `/participant/events/${eventId}`;
  }

  return focusedInbox();
}

export function notificationFocusId(searchParams) {
  const id = searchParams?.get?.('notification');
  return id && isUuid(id) ? id : null;
}
