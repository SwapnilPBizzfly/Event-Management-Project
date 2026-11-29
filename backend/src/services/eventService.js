'use strict';

const eventRepository = require('../repositories/eventRepository');
const registrationRepository = require('../repositories/registrationRepository');
const subscriptionRepository = require('../repositories/subscriptionRepository');
const activityLogRepository = require('../repositories/activityLogRepository');
const notificationService = require('./notificationService');
const { httpError } = require('../utils/httpError');
const { notifySafely } = require('../utils/notify');
const { isOrganizer } = require('../utils/roles');
const { activeSeats, availableSeats } = require('../utils/capacity');

function decorate(event) {
  const registrationCount = activeSeats(event.registrations);
  const { imageFile, imageMimeType, ...safeEvent } = event;
  return {
    ...safeEvent,
    // Only the stable public route is exposed; the generated storage name
    // stays server-side.
    imageUrl: imageFile ? `/api/events/${event.id}/image` : null,
    hasImage: Boolean(imageFile),
    availableCapacity: availableSeats(event.capacity, event.registrations),
    registrationCount,
    registrations: undefined,
  };
}

const eventData = (data) => ({
  ...data,
  eventDate: new Date(data.eventDate),
  endAt: data.endAt ? new Date(data.endAt) : null,
  registrationDeadline: data.registrationDeadline ? new Date(data.registrationDeadline) : null,
  amountPerPerson: data.amountPerPerson ?? null,
  status: 'PUBLISHED',
});

async function notifySubscribers(event, type, title, message) {
  const subscribers = await subscriptionRepository.findAll();
  await notificationService.createNotifications(
    subscribers.map(({ userId }) => ({ userId, eventId: event.id, type, title, message })),
  );
}

async function list(query) {
  const { q = '', location = '', venue = '', city = '', eventType = '', startDate, endDate, availableOnly = 'false' } = query;
  const page = Number(query.page || 1);
  const take = Number(query.limit || 12);
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(take) || take < 1 || take > 50) {
    throw httpError(400, 'Page must be positive and limit must be between 1 and 50');
  }
  if (String(q).length > 100 || String(location).length > 100) {
    throw httpError(400, 'Search filters must be 100 characters or fewer');
  }
  if (!['true', 'false'].includes(String(availableOnly))) {
    throw httpError(400, 'availableOnly must be true or false');
  }

  const filters = {
    q: String(q),
    location: String(location),
    venue: String(venue),
    city: String(city),
    eventType: String(eventType),
    availableOnly: String(availableOnly) === 'true',
  };
  for (const [field, value] of [['startDate', startDate], ['endDate', endDate]]) {
    if (!value) continue;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) throw httpError(400, `Invalid ${field}`);
    if (field === 'endDate' && /^\d{4}-\d{2}-\d{2}$/.test(String(value))) date.setUTCDate(date.getUTCDate() + 1);
    // event_date is TIMESTAMP WITHOUT TIME ZONE and stores UTC. Bind a
    // timezone-free UTC value so the connection's local timezone cannot shift
    // the comparison boundary.
    filters[field] = date.toISOString().slice(0, 19).replace('T', ' ');
  }
  if (startDate && endDate && new Date(startDate) > new Date(endDate)) {
    throw httpError(400, 'endDate must be on or after startDate');
  }

  const { events, total } = await eventRepository.listPublic(filters, page, take);
  return {
    events: events.map(decorate),
    pagination: { page, limit: take, total },
  };
}

async function get(id, user) {
  const event = await eventRepository.findPublicDetail(id, !isOrganizer(user?.role));
  if (!event) throw httpError(404, 'Event not found');
  return decorate(event);
}

async function create(data, organizer) {
  const event = await eventRepository.createWithLog(eventData(data), organizer.id);
  await notifySafely(notifySubscribers(
    event,
    'NEW_EVENT',
    'New Event Published',
    `${event.title} — ${event.eventDate.toLocaleString()} at ${event.venueName || event.location}.`,
  ));
  return event;
}

async function update(id, data, organizer) {
  const current = await eventRepository.findOwnedId(id, organizer.id);
  if (!current) throw httpError(404, 'Event not found');
  const result = await eventRepository.updateWithLock(current.id, organizer.id, eventData(data));
  if (!result || result.locked === false) throw httpError(409, 'Only upcoming active events can be edited.');
  if (result.conflict) throw httpError(400, `Capacity cannot be lower than ${result.count} active registrations`);
  const event = result.event;
  const registrations = await registrationRepository.findForEventNotifications(event.id);
  await notifySafely(notificationService.createNotifications(
    registrations.map(({ id: registrationId, participantId }) => ({
      userId: participantId,
      eventId: event.id,
      registrationId,
      type: 'EVENT_UPDATED',
      title: 'Event Updated',
      message: `The schedule or venue for ${event.title} has changed. Please review the latest information.`,
    })),
  ));
  return event;
}

async function remove(id, organizer) {
  const event = await eventRepository.findOwnedForCancellation(id, organizer.id);
  if (!event) throw httpError(404, 'Event not found');
  if (event.eventDate <= new Date() || event.status === 'CANCELLED') {
    throw httpError(409, 'Only upcoming active events can be cancelled.');
  }
  // Empty events can be deleted outright. Once registrations or orders exist
  // the record is cancelled instead so history is preserved and foreign keys
  // stay valid.
  const history = await eventRepository.countEventHistory(event.id);
  if (history.registrations === 0 && history.orders === 0) {
    const removed = await eventRepository.deleteOwned(event.id, organizer.id);
    if (!removed.count) throw httpError(404, 'Event not found');
    await activityLogRepository.create({
      adminId: organizer.id,
      action: 'EVENT_DELETED',
      description: `Deleted event ${event.title}.`,
    });
    return { deleted: true };
  }
  const cancelled = await eventRepository.cancelWithLog(event, organizer.id);
  if (!cancelled) throw httpError(409, 'Only upcoming active events can be cancelled.');
  const active = await registrationRepository.findForEventNotifications(event.id);
  await notifySafely(notificationService.createNotifications(
    active.map(({ id: registrationId, participantId }) => ({
      userId: participantId,
      eventId: event.id,
      registrationId,
      type: 'EVENT_CANCELLED',
      title: 'Event Cancelled',
      message: `${event.title} on ${event.eventDate.toLocaleString()} at ${event.venueName || event.location} has been cancelled.`,
    })),
  ));
  return { deleted: false };
}

async function attendees(eventId, organizer, query = {}) {
  const result = await eventRepository.findAttendees(eventId, organizer.id, query);
  if (!result) throw httpError(404, 'Event not found');
  return {
    ...result,
    pagination: {
      page: query.page || 1,
      limit: query.limit || 100,
      total: result.total,
    },
  };
}

module.exports = { list, get, create, update, remove, attendees, eventData };
