const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ORGANIZER_EVENT_PEOPLE = new Set(['REGISTRATION', 'REGISTRATION_CANCELLED', 'ATTENDANCE_UPDATE']);

export function isNotificationRead(item) {
  return Boolean(item?.isRead ?? item?.readAt);
}

/**
 * Resolve a notification to a real, role-appropriate destination.
 *
 * The backend stores only eventId/registrationId, never a URL, so the route is
 * derived here using the current role and notification type. Event-linked
 * records go to the event (or its participant list for organizer activity).
 * Records without a usable event open the notification center focused on that
 * exact id via ?notification=<id>, so every click has a visible result.
 */
export function notificationDestination(item, { organizer = false, basePath } = {}) {
  const inbox = basePath || (organizer ? '/organizer/notifications' : '/participant/notifications');
  if (!item) return inbox;

  const eventId = item.event?.id || item.eventId;
  const type = String(item.type || '').toUpperCase();
  const eventStatus = String(item.event?.status || '').toUpperCase();
  const eventDeleted = Object.prototype.hasOwnProperty.call(item, 'event') && !item.event;
  const eventUnavailable = eventDeleted || (!organizer && (eventStatus === 'CANCELLED' || type === 'EVENT_CANCELLED'));

  if (eventId && UUID.test(String(eventId)) && !eventUnavailable) {
    if (organizer && ORGANIZER_EVENT_PEOPLE.has(type)) return `/organizer/events/${eventId}/participants`;
    return organizer ? `/organizer/events/${eventId}` : `/participant/events/${eventId}`;
  }

  return item.id ? `${inbox}?notification=${encodeURIComponent(item.id)}` : inbox;
}
