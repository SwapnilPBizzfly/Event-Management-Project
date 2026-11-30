'use strict';

const { Prisma } = require('@prisma/client');
const { prisma } = require('../config/prisma');
const registrationRepository = require('./registrationRepository');
const activityLogRepository = require('./activityLogRepository');

// Include the order quantity so capacity is always measured in seats rather
// than registration rows (an order may reserve several seats at once).
const activeRegistrationSelect = {
  id: true,
  participantId: true,
  paymentStatus: true,
  quantity: true,
  order: { select: { quantity: true } },
};

const publicInclude = {
  organizer: { select: { name: true } },
  eventTicket: { select: { ticketType: true, price: true, currency: true, minQuantity: true, maxQuantity: true } },
  // Public-facing venue metadata powers the event header and map link. The
  // private meeting URL/instructions stay out of anonymous responses.
  eventVenue: {
    select: {
      venueType: true,
      venueName: true,
      address: true,
      city: true,
      state: true,
      postalCode: true,
      meetingPlatform: true,
    },
  },
  registrationSettings: {
    select: { enableOnlineRegistration: true, allowRegistrationCancellation: true },
  },
  registrations: { where: { status: 'REGISTERED' }, select: activeRegistrationSelect },
};

// Escape LIKE metacharacters so a search for "%" matches a literal percent
// sign instead of every row. Values remain bound parameters.
function likePattern(value) {
  return `%${String(value).replace(/[\\%_]/g, '\\$&')}%`;
}

function buildPublicWhere(filters) {
  const parts = [Prisma.sql`event_date > NOW()`, Prisma.sql`status IN ('APPROVED', 'PUBLISHED')`];
  if (filters.q) {
    const pattern = likePattern(filters.q);
    parts.push(Prisma.sql`(title ILIKE ${pattern} OR description ILIKE ${pattern})`);
  }
  if (filters.location) parts.push(Prisma.sql`location ILIKE ${likePattern(filters.location)}`);
  if (filters.venue) parts.push(Prisma.sql`venue_name ILIKE ${likePattern(filters.venue)}`);
  if (filters.city) parts.push(Prisma.sql`city ILIKE ${likePattern(filters.city)}`);
  if (filters.eventType) parts.push(Prisma.sql`event_type ILIKE ${likePattern(filters.eventType)}`);
  if (filters.startDate) parts.push(Prisma.sql`event_date >= ${filters.startDate}::timestamp`);
  if (filters.endDate) parts.push(Prisma.sql`event_date < ${filters.endDate}::timestamp`);
  if (filters.availableOnly) {
    // Same seat-based rule as the transactional registration check. Pending
    // orders hold seats; expired/failed/refunded orders do not.
    parts.push(Prisma.sql`(registration_deadline IS NULL OR registration_deadline > NOW()) AND capacity > (
      SELECT COALESCE(SUM(COALESCE(o.quantity, r.quantity, 1)), 0)
      FROM registrations r LEFT JOIN orders o ON o.id = r.order_id
      WHERE r.event_id = events.id AND r.status = 'REGISTERED'
        AND r.payment_status IN ('NOT_REQUIRED', 'PENDING', 'PAID')
    )`);
  }
  return Prisma.join(parts, ' AND ');
}

async function listPublic(filters, page, take) {
  const where = buildPublicWhere(filters);
  const [ids, counts] = await Promise.all([
    prisma.$queryRaw(Prisma.sql`SELECT id FROM events WHERE ${where} ORDER BY event_date ASC LIMIT ${take} OFFSET ${(page - 1) * take}`),
    prisma.$queryRaw(Prisma.sql`SELECT COUNT(*)::int AS total FROM events WHERE ${where}`),
  ]);
  const events = ids.length
    ? await prisma.event.findMany({
        where: { id: { in: ids.map((row) => row.id) } },
        orderBy: { eventDate: 'asc' },
        include: publicInclude,
      })
    : [];
  return { events, total: counts[0].total };
}

function findPublicDetail(id, publicOnly = true) {
  return prisma.event.findFirst({
    where: {
      id,
      ...(publicOnly ? { status: { in: ['APPROVED', 'PUBLISHED', 'COMPLETED'] } } : {}),
    },
    include: {
      organizer: { select: { name: true } },
      category: true,
      eventTicket: { select: { ticketType: true, price: true, currency: true, minQuantity: true, maxQuantity: true } },
      eventVenue: {
        select: {
          venueType: true,
          venueName: true,
          address: true,
          city: true,
          state: true,
          postalCode: true,
          meetingPlatform: true,
        },
      },
      registrationSettings: {
        select: { enableOnlineRegistration: true, allowRegistrationCancellation: true },
      },
      registrations: { where: { status: 'REGISTERED' }, select: activeRegistrationSelect },
    },
  });
}

function findAvailability(id) {
  return prisma.event.findUnique({
    where: { id },
    select: {
      id: true,
      title: true,
      status: true,
      eventDate: true,
      endAt: true,
      registrationDeadline: true,
      registrationStartAt: true,
      capacity: true,
      collectMoney: true,
      amountPerPerson: true,
      eventTicket: { select: { ticketType: true, price: true } },
      taxRate: true,
      taxLabel: true,
    },
  });
}

function findOwnedId(id, organizerId) {
  return prisma.event.findFirst({
    where: { id, organizerId },
    select: { id: true, imageFile: true, imageMimeType: true },
  });
}

function createWithLog(data, organizerId) {
  return prisma.$transaction(async (tx) => {
    const created = await tx.event.create({ data: { ...data, organizerId } });
    await activityLogRepository.create({
      adminId: organizerId,
      actorId: organizerId,
      actorRole: 'ORGANIZER',
      eventId: created.id,
      action: 'EVENT_CREATED',
      activityType: 'EVENT_CREATED',
      description: `Created event ${created.title}.`,
      entityType: 'EVENT',
      entityId: created.id,
    }, tx);
    if (created.status === 'PUBLISHED') {
      await activityLogRepository.create({
        adminId: organizerId,
        actorId: organizerId,
        actorRole: 'ORGANIZER',
        eventId: created.id,
        action: 'EVENT_PUBLISHED',
        activityType: 'EVENT_PUBLISHED',
        description: `Published event ${created.title}.`,
        entityType: 'EVENT',
        entityId: created.id,
      }, tx);
    }
    return created;
  });
}

function lockEvent(client, id) {
  return client.$queryRaw(Prisma.sql`SELECT id, event_date, status FROM events WHERE id = ${id}::uuid FOR UPDATE`);
}

// Capacity edits must compare against reserved seats, not row counts, or a
// multi-seat order could overbook the event.
function countActiveRegistrations(client, eventId) {
  return registrationRepository.countActive(client, eventId);
}

function updateWithLock(id, organizerId, data) {
  return prisma.$transaction(async (tx) => {
    const current = await findOwnedId(id, organizerId);
    if (!current) return null;
    const rows = await lockEvent(tx, current.id);
    if (!rows[0] || rows[0].status === 'CANCELLED' || rows[0].event_date <= new Date()) {
      return { locked: false };
    }
    const count = await countActiveRegistrations(tx, current.id);
    if (data.capacity < count) return { locked: true, count, conflict: true };
    const updated = await tx.event.update({
      where: { id: current.id },
      data: { ...data, status: rows[0].status },
    });
    await activityLogRepository.create({
      adminId: organizerId,
      actorId: organizerId,
      actorRole: 'ORGANIZER',
      eventId: updated.id,
      action: 'EVENT_UPDATED',
      activityType: 'EVENT_UPDATED',
      description: `Updated event ${updated.title}.`,
      entityType: 'EVENT',
      entityId: updated.id,
    }, tx);
    if (data.status === 'PUBLISHED' && rows[0].status !== 'PUBLISHED') {
      await activityLogRepository.create({
        adminId: organizerId,
        actorId: organizerId,
        actorRole: 'ORGANIZER',
        eventId: updated.id,
        action: 'EVENT_PUBLISHED',
        activityType: 'EVENT_PUBLISHED',
        description: `Published event ${updated.title}.`,
        entityType: 'EVENT',
        entityId: updated.id,
      }, tx);
    }
    return { event: updated, count };
  });
}

function findActiveRegistrations(eventId) {
  return prisma.registration.findMany({
    where: { eventId, status: 'REGISTERED' },
    select: { id: true, participantId: true },
  });
}

function findOwnedForCancellation(id, organizerId) {
  return prisma.event.findFirst({ where: { id, organizerId } });
}

function findEventSummary(id) {
  return prisma.event.findUnique({ where: { id }, select: { title: true, organizerId: true } });
}

// Orders reference events with RESTRICT, so an event with orders can only be
// cancelled, never hard-deleted. Registration history is retained the same way.
function countEventHistory(eventId) {
  return Promise.all([
    prisma.registration.count({ where: { eventId } }),
    prisma.order.count({ where: { eventId } }),
  ]).then(([registrations, orders]) => ({ registrations, orders }));
}

async function cancelWithLog(event, organizerId) {
  return prisma.$transaction(async (tx) => {
    const rows = await lockEvent(tx, event.id);
    if (!rows[0] || rows[0].status === 'CANCELLED' || new Date(rows[0].event_date) <= new Date()) {
      return false;
    }
    await tx.event.update({ where: { id: event.id }, data: { status: 'CANCELLED' } });
    await activityLogRepository.create({
      adminId: organizerId,
      actorId: organizerId,
      actorRole: 'ORGANIZER',
      eventId: event.id,
      action: 'EVENT_CANCELLED',
      activityType: 'EVENT_CANCELLED',
      description: `Cancelled event ${event.title}.`,
      entityType: 'EVENT',
      entityId: event.id,
    }, tx);
    return true;
  });
}

// An event with no registration history can be removed outright; events that
// already have registrations are kept as a cancelled record for history.
function deleteOwned(id, organizerId) {
  return prisma.event.deleteMany({ where: { id, organizerId } });
}

async function findAttendees(eventId, organizerId, filters = {}) {
  const event = await prisma.event.findFirst({
    where: { id: eventId, organizerId },
    select: { id: true },
  });
  if (!event) return null;
  const contains = filters.q ? { contains: filters.q, mode: 'insensitive' } : undefined;
  const where = {
    eventId,
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.paymentStatus ? { paymentStatus: filters.paymentStatus } : {}),
    ...(filters.attendance ? { attendance: filters.attendance } : {}),
    ...(filters.registrationId ? { id: filters.registrationId } : {}),
    ...(contains
      ? {
          OR: [
            { firstName: contains },
            { lastName: contains },
            { emailSnapshot: contains },
            { mobile: contains },
            { organization: contains },
            { registrationNumber: contains },
            { participant: { name: contains } },
            { participant: { email: contains } },
            { ticketCategory: { name: contains } },
          ],
        }
      : {}),
  };
  const [registrations, total, activeRegistrations] = await Promise.all([
    prisma.registration.findMany({
      where,
      include: {
        participant: { select: { name: true, email: true } },
        ticketCategory: { select: { name: true, code: true } },
      },
      orderBy: { registeredAt: 'asc' },
      skip: ((filters.page || 1) - 1) * (filters.limit || 100),
      take: filters.limit || 100,
    }),
    prisma.registration.count({ where }),
    prisma.registration.findMany({
      where: { eventId, status: 'REGISTERED' },
      select: { attendance: true },
    }),
  ]);
  return {
    registrations,
    total,
    count: activeRegistrations.length,
    attended: activeRegistrations.filter((row) => row.attendance === 'ATTENDED').length,
    notAttended: activeRegistrations.filter((row) => row.attendance !== 'ATTENDED').length,
  };
}

function findForOrganizerList(organizerId, filters) {
  return prisma.event.findMany({
    where: {
      organizerId,
      title: filters.q ? { contains: filters.q, mode: 'insensitive' } : undefined,
      eventType: filters.eventType ? { contains: filters.eventType, mode: 'insensitive' } : undefined,
      location: filters.location ? { contains: filters.location, mode: 'insensitive' } : undefined,
      venueName: filters.venue ? { contains: filters.venue, mode: 'insensitive' } : undefined,
      city: filters.city ? { contains: filters.city, mode: 'insensitive' } : undefined,
      eventDate: { gte: filters.from || undefined, lte: filters.to || undefined },
    },
    include: { registrations: { where: { status: 'REGISTERED' }, select: activeRegistrationSelect } },
    orderBy: { eventDate: 'asc' },
  });
}

function findForDashboard(organizerId) {
  return Promise.all([
    prisma.event.findMany({
      where: { organizerId },
      orderBy: { eventDate: 'asc' },
      include: { registrations: { where: { status: 'REGISTERED' }, select: { ...activeRegistrationSelect, registeredAt: true } } },
    }),
    prisma.registration.findMany({
      where: { event: { organizerId } },
      orderBy: { registeredAt: 'desc' },
      take: 10,
      include: {
        event: { select: { id: true, title: true, eventDate: true } },
        participant: { select: { name: true, email: true } },
      },
    }),
  ]);
}

function findForOrganizerHistory(organizerId) {
  return prisma.event.findMany({
    where: { organizerId },
    select: {
      id: true,
      title: true,
      eventType: true,
      eventDate: true,
      endAt: true,
      location: true,
      venueName: true,
      city: true,
      status: true,
    },
  });
}

function findReminderEvents(target) {
  return prisma.event.findMany({
    where: {
      reminderEnabled: true,
      status: { in: ['APPROVED', 'PUBLISHED'] },
      eventDate: {
        gte: new Date(target.getTime() - 12 * 60 * 60 * 1000),
        lte: new Date(target.getTime() + 60_000),
      },
    },
    select: { id: true, title: true, eventDate: true, venueName: true, location: true },
  });
}

function findForSearch(where, take = 8) {
  return prisma.event.findMany({
    where,
    take,
    orderBy: { eventDate: 'asc' },
    select: { id: true, title: true, eventDate: true, location: true },
  });
}

module.exports = {
  likePattern,
  listPublic,
  findPublicDetail,
  findAvailability,
  findOwnedId,
  createWithLog,
  lockEvent,
  countActiveRegistrations,
  updateWithLock,
  findActiveRegistrations,
  findOwnedForCancellation,
  findEventSummary,
  countEventHistory,
  cancelWithLog,
  deleteOwned,
  findAttendees,
  findForOrganizerList,
  findForDashboard,
  findForOrganizerHistory,
  findReminderEvents,
  findForSearch,
};
