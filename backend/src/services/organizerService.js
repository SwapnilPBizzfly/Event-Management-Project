'use strict';

const eventRepository = require('../repositories/eventRepository');
const dashboardRepository = require('../repositories/dashboardRepository');
const { httpError } = require('../utils/httpError');
const { ACTIVE_PAYMENT_STATUSES, activeSeats, availableSeats } = require('../utils/capacity');
const { derivedEventStatus } = require('../utils/eventStatus');
const { dashboardQuerySchema } = require('../validators');
const eventImageService = require('./eventImageService');
const { assetUrl } = require('../utils/assetUrl');

function derivedStatus(event, now = new Date()) {
  return derivedEventStatus(event, now);
}

// Date-only filters are interpreted as UTC calendar days so the same range
// produces the same numbers regardless of the browser's time zone.
function rangeBoundary(value, endOfDay = false) {
  if (!value) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(value))) {
    const date = new Date(`${value}T00:00:00.000Z`);
    if (endOfDay) date.setUTCDate(date.getUTCDate() + 1);
    return date;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function dateRange(value) {
  const from = rangeBoundary(value?.startDate, false);
  const to = rangeBoundary(value?.endDate, true);
  return { from, to };
}

function fieldRange(field, from, to) {
  if (!from && !to) return {};
  return { [field]: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } };
}

async function listEvents(query, organizer, req) {
  const { q = '', status = '', eventType = '', location = '', venue = '', city = '', startDate, endDate } = query;
  if ([q, status, eventType, location, venue, city].some((value) => String(value).length > 100)) {
    throw httpError(400, 'Search filters must be 100 characters or fewer.');
  }
  const normalizedStatus = String(status).toUpperCase();
  if (normalizedStatus && !['UPCOMING', 'RUNNING', 'ENDED', 'CANCELLED'].includes(normalizedStatus)) {
    throw httpError(400, 'Invalid event status.');
  }
  const parsedFrom = rangeBoundary(startDate, false);
  const parsedTo = rangeBoundary(endDate, true);
  if ((startDate && !parsedFrom) || (endDate && !parsedTo) || (parsedFrom && parsedTo && parsedFrom > parsedTo)) {
    throw httpError(400, 'Choose a valid date range.');
  }

  const events = await eventRepository.findForOrganizerList(organizer.id, {
    q: String(q),
    eventType: String(eventType),
    location: String(location),
    venue: String(venue),
    city: String(city),
    from: parsedFrom,
    to: parsedTo,
  });
  const now = new Date();
  const filtered = events
    .map((event) => {
      const statusValue = derivedStatus(event, now);
      const registrationCount = activeSeats(event.registrations);
      const { imageFile, imageMimeType, ...safeEvent } = event;
      return {
        ...safeEvent,
        derivedStatus: statusValue,
        registrationCount,
        availableSeats: availableSeats(event.capacity, event.registrations),
        imageUrl: assetUrl(req, imageFile ? `${eventImageService.STATIC_PREFIX}/${imageFile}` : null),
        hasImage: Boolean(imageFile),
        registrations: undefined,
      };
    })
    .filter((event) => !normalizedStatus || event.derivedStatus === normalizedStatus);
  const page = Number(query.page || 1);
  const limit = Number(query.limit || 100);
  return {
    events: filtered.slice((page - 1) * limit, page * limit),
    pagination: { page, limit, total: filtered.length },
  };
}

// All analytics are derived from records fetched for the dashboard, so no
// extra queries (or synthetic sample data) are needed.
function buildAnalytics(events, now = new Date()) {
  const monthKey = (date) => `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
  const months = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (5 - index), 1));
    return {
      key: monthKey(date),
      label: new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' }).format(date),
      count: 0,
    };
  });
  const buckets = new Map(months.map((month) => [month.key, month]));
  const statusBreakdown = { UPCOMING: 0, RUNNING: 0, ENDED: 0, CANCELLED: 0 };

  for (const event of events) {
    const status = derivedStatus(event, now);
    statusBreakdown[status] += 1;
    for (const registration of event.registrations) {
      if (registration.status === 'CANCELLED') continue;
      const bucket = buckets.get(monthKey(new Date(registration.registeredAt)));
      if (bucket) bucket.count += 1;
    }
  }

  const topEvents = events
    .map((event) => ({
      id: event.id,
      title: event.title,
      registered: activeSeats(event.registrations),
      capacity: event.capacity,
    }))
    .sort((a, b) => b.registered - a.registered || a.title.localeCompare(b.title))
    .slice(0, 5);

  return { monthlyRegistrations: months, statusBreakdown, topEvents };
}

function countGroupedRegistrations(groups) {
  const totals = { totalRegistrations: 0, successfulRegistrations: 0, pendingRegistrations: 0, cancelledRegistrations: 0 };
  for (const group of groups) {
    const count = group._count?._all || 0;
    if (group.status === 'CANCELLED') {
      totals.cancelledRegistrations += count;
      continue;
    }
    if (group.status !== 'REGISTERED') continue;
    // Pending payments hold a seat but are not confirmed registrations;
    // refunded/failed records are excluded from every headline number.
    if (ACTIVE_PAYMENT_STATUSES.has(group.paymentStatus)) totals.totalRegistrations += count;
    if (group.paymentStatus === 'PAID' || group.paymentStatus === 'NOT_REQUIRED') totals.successfulRegistrations += count;
    if (group.paymentStatus === 'PENDING') totals.pendingRegistrations += count;
  }
  return totals;
}

function eventSummary(event, now, req) {
  const { imageFile, imageMimeType, registrations, ...safeEvent } = event;
  return {
    ...safeEvent,
    derivedStatus: derivedStatus(event, now),
    registrationCount: activeSeats(registrations),
    availableSeats: availableSeats(event.capacity, registrations),
    imageUrl: assetUrl(req, imageFile ? `${eventImageService.STATIC_PREFIX}/${imageFile}` : null),
    hasImage: Boolean(imageFile),
  };
}

/**
 * One authoritative dashboard snapshot. Every count is scoped to the
 * authenticated organizer via event ownership, and derived from database rows.
 */
async function dashboard(organizer, query = {}, req = null) {
  const parsed = dashboardQuerySchema.parse(query || {});
  const { from, to } = dateRange(parsed);
  const now = new Date();
  const eventRange = fieldRange('eventDate', from, to);
  const registrationRange = fieldRange('registeredAt', from, to);
  const feedbackRange = fieldRange('createdAt', from, to);

  const [events, registrationStats, recentRegistrations, recentEvents, feedbackCount, activitySummary] = await Promise.all([
    dashboardRepository.eventsForDashboard(organizer.id, eventRange),
    dashboardRepository.registrationStats(organizer.id, registrationRange),
    dashboardRepository.recentRegistrations(organizer.id, registrationRange),
    dashboardRepository.recentEvents(organizer.id, eventRange),
    dashboardRepository.feedbackCount(organizer.id, feedbackRange),
    dashboardRepository.activitySummary(organizer.id),
  ]);

  const counts = countGroupedRegistrations(registrationStats.groups);
  const statuses = events.map((event) => derivedStatus(event, now));
  const upcomingIndexes = statuses.map((status, index) => (status === 'UPCOMING' ? index : -1)).filter((index) => index >= 0);
  const totalAvailableSeats = upcomingIndexes.reduce((sum, index) => (
    sum + availableSeats(events[index].capacity, events[index].registrations)
  ), 0);
  const scheduleStart = from && from > now ? from : now;
  const upcomingSchedule = (await dashboardRepository.upcomingEvents(organizer.id, scheduleStart))
    .map((event) => ({ ...event, derivedStatus: derivedStatus(event, now) }));

  return {
    totalEvents: events.length,
    upcomingEvents: statuses.filter((status) => status === 'UPCOMING').length,
    runningEvents: statuses.filter((status) => status === 'RUNNING').length,
    endedEvents: statuses.filter((status) => status === 'ENDED').length,
    cancelledEvents: statuses.filter((status) => status === 'CANCELLED').length,
    ...counts,
    // A participant is a distinct person, even when they registered for
    // several events. Only active registrations hold a place.
    totalParticipants: new Set(registrationStats.participants.map((row) => row.participantId)).size,
    totalAvailableSeats,
    feedbackCount,
    activityCount: activitySummary.count,
    range: { startDate: from ? from.toISOString() : null, endDate: to ? to.toISOString() : null },
    analytics: buildAnalytics(events, now),
    events: events.map((event) => eventSummary(event, now, req)),
    recentEvents: recentEvents.map((event) => ({ ...event, derivedStatus: derivedStatus(event, now) })),
    upcomingSchedule,
    recentRegistrations,
    activities: activitySummary.activities,
  };
}

module.exports = { listEvents, dashboard, derivedStatus, buildAnalytics };
