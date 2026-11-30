'use strict';

const eventRepository = require('../repositories/eventRepository');
const registrationRepository = require('../repositories/registrationRepository');
const subscriptionRepository = require('../repositories/subscriptionRepository');
const activityLogRepository = require('../repositories/activityLogRepository');
const notificationService = require('./notificationService');
const eventImageService = require('./eventImageService');
const { planFor } = require('./registrationPlanService');
const { prisma } = require('../config/prisma');
const gateway = require('../config/gateway');
const { httpError } = require('../utils/httpError');
const { notifySafely } = require('../utils/notify');
const { isOrganizer } = require('../utils/roles');
const { activeSeats, availableSeats } = require('../utils/capacity');
const { assetUrl } = require('../utils/assetUrl');

function decorate(event, req) {
  const registrationCount = activeSeats(event.registrations);
  const { imageFile, imageMimeType, ...safeEvent } = event;
  return {
    ...safeEvent,
    // The static asset mount is immutable and cacheable. An absolute URL is
    // required because the SPA and API normally run on different origins.
    imageUrl: assetUrl(req, imageFile ? `${eventImageService.STATIC_PREFIX}/${imageFile}` : null),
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

async function list(query, req) {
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
    events: events.map((event) => decorate(event, req)),
    pagination: { page, limit: take, total },
  };
}

async function get(id, user, req) {
  const event = await eventRepository.findPublicDetail(id, !isOrganizer(user?.role));
  if (!event) throw httpError(404, 'Event not found');
  return decorate(event, req);
}

// Public availability snapshot used by the event page before a registration
// attempt. The final decision is always repeated inside the transactional
// registration/checkout path; this endpoint is only for the UI state.
async function availability(id) {
  const event = await eventRepository.findAvailability(id);
  if (!event) throw httpError(404, 'Event not found');
  const [registeredSeats, activeTickets, settings] = await Promise.all([
    registrationRepository.countActive(prisma, id),
    prisma.ticketCategory.count({ where: { eventId: id, status: 'ACTIVE' } }),
    prisma.platformSettings.findUnique({ where: { id: 'platform' } }),
  ]);
  const plan = planFor(event, activeTickets);
  const availableSeats = Math.max(0, Number(event.capacity || 0) - registeredSeats);
  const now = new Date();

  let reason = '';
  if (event.status === 'CANCELLED') reason = 'This event has been cancelled.';
  else if (!['APPROVED', 'PUBLISHED'].includes(event.status)) reason = 'This event is not open for registration yet.';
  else if (event.registrationStartAt && new Date(event.registrationStartAt) > now) reason = 'Registration has not opened yet.';
  else if (event.eventDate <= now) reason = 'This event has ended.';
  else if (event.registrationDeadline && new Date(event.registrationDeadline) <= now) reason = 'Registration is closed.';
  else if (availableSeats <= 0) reason = 'This event is full.';
  else if (plan.mode === 'UNAVAILABLE' || (plan.requiresCheckout && !plan.hasOnlineTickets)) reason = plan.message;

  return {
    eventId: event.id,
    status: event.status,
    registrationOpen: !reason,
    reason: reason || plan.message,
    eventDate: event.eventDate,
    endAt: event.endAt,
    registrationDeadline: event.registrationDeadline,
    registrationStartAt: event.registrationStartAt,
    capacity: event.capacity,
    registeredSeats,
    availableSeats,
    payment: {
      ...plan,
      currency: settings?.currency || 'INR',
      gatewayConfigured: gateway.isConfigured(),
    },
  };
}

async function create(data, organizer, image, req) {
  const { removeImage, ...cleanData } = data;
  let storedName = null;
  try {
    if (image) storedName = await eventImageService.write(image.buffer, image.extension);
    const event = await eventRepository.createWithLog(eventData({
      ...cleanData,
      imageFile: storedName,
      imageMimeType: image ? image.mimeType : null,
    }), organizer.id);
    await notifySafely(notifySubscribers(
      event,
      'NEW_EVENT',
      'New Event Published',
      `${event.title} — ${event.eventDate.toLocaleString()} at ${event.venueName || event.location}.`,
    ));
    return decorate(event, req);
  } catch (error) {
    if (storedName) await eventImageService.remove(storedName);
    throw error;
  }
}

async function update(id, data, organizer, image, req) {
  const { removeImage = false, ...cleanData } = data;
  const current = await eventRepository.findOwnedId(id, organizer.id);
  if (!current) throw httpError(404, 'Event not found');

  let storedName = null;
  try {
    if (image) storedName = await eventImageService.write(image.buffer, image.extension);
    const nextImageFile = image ? storedName : (removeImage ? null : current.imageFile);
    const nextMimeType = image ? image.mimeType : (removeImage ? null : current.imageMimeType);
    const result = await eventRepository.updateWithLock(current.id, organizer.id, eventData({
      ...cleanData,
      imageFile: nextImageFile,
      imageMimeType: nextMimeType,
    }));
    if (!result || result.locked === false) throw httpError(409, 'Only upcoming active events can be edited.');
    if (result.conflict) throw httpError(400, `Capacity cannot be lower than ${result.count} active registrations`);
    const event = result.event;
    if (current.imageFile && current.imageFile !== nextImageFile) {
      await eventImageService.remove(current.imageFile);
    }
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
    return decorate(event, req);
  } catch (error) {
    if (storedName) await eventImageService.remove(storedName);
    throw error;
  }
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
    if (event.imageFile) await eventImageService.remove(event.imageFile);
    await activityLogRepository.create({
      adminId: organizer.id,
      actorId: organizer.id,
      actorRole: 'ORGANIZER',
      action: 'EVENT_DELETED',
      activityType: 'EVENT_DELETED',
      description: `Deleted event ${event.title}.`,
      // The event row no longer exists; keep its id as a legacy entity id
      // without creating a foreign-key reference to a deleted event.
      entityType: 'DELETED_EVENT',
      entityId: event.id,
      metadata: { deletedEventId: event.id },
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

module.exports = { list, get, availability, create, update, remove, attendees, eventData };
