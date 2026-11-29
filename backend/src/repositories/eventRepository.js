'use strict';

const { Prisma } = require('@prisma/client');
const { prisma } = require('../config/prisma');

const publicInclude = {
  organizer: { select: { name: true } },
  registrations: { where: { status: 'REGISTERED' }, select: { id: true } },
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
    parts.push(Prisma.sql`(registration_deadline IS NULL OR registration_deadline > NOW()) AND capacity > (SELECT COUNT(*) FROM registrations r WHERE r.event_id = events.id AND r.status = 'REGISTERED')`);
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
      registrations: { where: { status: 'REGISTERED' }, select: { id: true } },
    },
  });
}

function findOwnedId(id, organizerId) {
  return prisma.event.findFirst({ where: { id, organizerId }, select: { id: true } });
}

function createWithLog(data, organizerId) {
  return prisma.$transaction(async (tx) => {
    const created = await tx.event.create({ data: { ...data, organizerId } });
    await tx.activityLog.create({
      data: { adminId: organizerId, action: 'EVENT_CREATED', description: `Created event ${created.title}.` },
    });
    return created;
  });
}

function lockEvent(client, id) {
  return client.$queryRaw(Prisma.sql`SELECT id, event_date, status FROM events WHERE id = ${id}::uuid FOR UPDATE`);
}

function countActiveRegistrations(client, eventId) {
  return client.registration.count({ where: { eventId, status: 'REGISTERED' } });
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
    await tx.activityLog.create({
      data: { adminId: organizerId, action: 'EVENT_EDITED', description: `Updated event ${updated.title}.` },
    });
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

async function cancelWithLog(event, organizerId) {
  return prisma.$transaction(async (tx) => {
    const rows = await lockEvent(tx, event.id);
    if (!rows[0] || rows[0].status === 'CANCELLED' || new Date(rows[0].event_date) <= new Date()) {
      return false;
    }
    await tx.event.update({ where: { id: event.id }, data: { status: 'CANCELLED' } });
    await tx.activityLog.create({
      data: { adminId: organizerId, action: 'EVENT_CANCELLED', description: `Cancelled event ${event.title}.` },
    });
    return true;
  });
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
    ...(filters.attendance ? { attendance: filters.attendance } : {}),
    ...(contains
      ? {
          OR: [
            { firstName: contains },
            { lastName: contains },
            { emailSnapshot: contains },
            { mobile: contains },
            { organization: contains },
          ],
        }
      : {}),
  };
  const [registrations, total, activeRegistrations] = await Promise.all([
    prisma.registration.findMany({
      where,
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
    include: { registrations: { where: { status: 'REGISTERED' }, select: { id: true } } },
    orderBy: { eventDate: 'asc' },
  });
}

function findForDashboard(organizerId) {
  return Promise.all([
    prisma.event.findMany({
      where: { organizerId },
      orderBy: { eventDate: 'asc' },
      include: { registrations: { where: { status: 'REGISTERED' }, select: { id: true, registeredAt: true } } },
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
  findOwnedId,
  createWithLog,
  lockEvent,
  countActiveRegistrations,
  updateWithLock,
  findActiveRegistrations,
  findOwnedForCancellation,
  findEventSummary,
  cancelWithLog,
  findAttendees,
  findForOrganizerList,
  findForDashboard,
  findForOrganizerHistory,
  findReminderEvents,
  findForSearch,
};
