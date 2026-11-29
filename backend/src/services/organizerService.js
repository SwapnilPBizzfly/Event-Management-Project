'use strict';

const eventRepository = require('../repositories/eventRepository');
const feedbackRepository = require('../repositories/feedbackRepository');
const activityLogRepository = require('../repositories/activityLogRepository');
const { httpError } = require('../utils/httpError');
const { ACTIVE_PAYMENT_STATUSES, activeSeats, availableSeats } = require('../utils/capacity');

function derivedStatus(event, now = new Date()) {
  if (event.status === 'CANCELLED') return 'CANCELLED';
  if (event.eventDate > now) return 'UPCOMING';
  if (event.endAt && event.endAt > now) return 'RUNNING';
  return 'ENDED';
}

async function listEvents(query, organizer) {
  const { q = '', status = '', eventType = '', location = '', venue = '', city = '', startDate, endDate } = query;
  if ([q, status, eventType, location, venue, city].some((value) => String(value).length > 100)) {
    throw httpError(400, 'Search filters must be 100 characters or fewer.');
  }
  const normalizedStatus = String(status).toUpperCase();
  if (normalizedStatus && !['UPCOMING', 'RUNNING', 'ENDED', 'CANCELLED'].includes(normalizedStatus)) {
    throw httpError(400, 'Invalid event status.');
  }
  const date = (value) => {
    if (!value) return null;
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? false : parsed;
  };
  const from = date(startDate);
  const to = date(endDate);
  if (from === false || to === false || (from && to && from > to)) throw httpError(400, 'Choose a valid date range.');
  if (from && /^\d{4}-\d{2}-\d{2}$/.test(String(startDate))) from.setUTCHours(0, 0, 0, 0);
  if (to && /^\d{4}-\d{2}-\d{2}$/.test(String(endDate))) to.setUTCHours(23, 59, 59, 999);

  const events = await eventRepository.findForOrganizerList(organizer.id, {
    q: String(q),
    eventType: String(eventType),
    location: String(location),
    venue: String(venue),
    city: String(city),
    from,
    to,
  });
  const now = new Date();
  const filtered = events
    .map((event) => {
      const statusValue = derivedStatus(event, now);
      const registrationCount = activeSeats(event.registrations);
      return {
        ...event,
        derivedStatus: statusValue,
        registrationCount,
        availableSeats: availableSeats(event.capacity, event.registrations),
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

// All analytics are derived from records already fetched for the dashboard,
// so no extra queries (or synthetic sample data) are needed.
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

async function dashboard(organizer) {
  const now = new Date();
  const [events, recentRegistrations] = await eventRepository.findForDashboard(organizer.id);
  const activeEvents = events.filter((event) => event.status !== 'CANCELLED');
  const upcoming = activeEvents.filter((event) => event.eventDate > now);
  const running = activeEvents.filter((event) => event.eventDate <= now && event.endAt && event.endAt > now);
  const ended = activeEvents.filter((event) => (event.endAt || event.eventDate) <= now);
  const activeRegistrations = events.flatMap((event) => event.registrations)
    .filter((registration) => ACTIVE_PAYMENT_STATUSES.has(registration.paymentStatus));
  const totalRegistrations = events.reduce((sum, event) => sum + activeSeats(event.registrations), 0);
  // Distinct people behind the active registrations, and the subset whose
  // registration is actually confirmed (free or paid), not merely pending.
  const totalParticipants = new Set(activeRegistrations.map((registration) => registration.participantId)).size;
  const successfulRegistrations = activeSeats(
    activeRegistrations.filter((registration) => ['NOT_REQUIRED', 'PAID'].includes(registration.paymentStatus)),
  );
  const totalAvailableSeats = upcoming.reduce(
    (sum, event) => sum + availableSeats(event.capacity, event.registrations),
    0,
  );
  const [feedbackCount, activities, activityCount] = await Promise.all([
    feedbackRepository.countForOrganizer(organizer.id),
    activityLogRepository.findMany({ adminId: organizer.id }, 8),
    activityLogRepository.count({ adminId: organizer.id }),
  ]);
  return {
    totalEvents: events.length,
    upcomingEvents: upcoming.length,
    runningEvents: running.length,
    endedEvents: ended.length,
    feedbackCount,
    activityCount,
    totalRegistrations,
    totalParticipants,
    successfulRegistrations,
    totalAvailableSeats,
    analytics: buildAnalytics(events, now),
    events: events.map((event) => ({
      ...event,
      registrationCount: activeSeats(event.registrations),
      availableCapacity: availableSeats(event.capacity, event.registrations),
      registrations: undefined,
    })),
    recentRegistrations,
    activities,
  };
}

module.exports = { listEvents, dashboard, derivedStatus, buildAnalytics };
