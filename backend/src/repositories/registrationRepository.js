'use strict';

const { Prisma } = require('@prisma/client');
const { prisma } = require('../config/prisma');

const mineInclude = {
  event: { include: { organizer: { select: { name: true } } } },
};

function lockEventForRegistration(client, eventId) {
  return client.$queryRaw(Prisma.sql`SELECT id, capacity, event_date, registration_deadline, status, organizer_id, title FROM events WHERE id = ${eventId}::uuid FOR UPDATE`);
}

function findPrior(client, eventId, participantId) {
  return client.registration.findUnique({ where: { eventId_participantId: { eventId, participantId } } });
}

// Capacity is measured in seats, not registration rows: one order can reserve
// several seats. Legacy registrations without an order still reserve one seat.
async function countActive(client, eventId) {
  const rows = await client.$queryRaw(Prisma.sql`
    SELECT COALESCE(SUM(COALESCE(o.quantity, 1)), 0)::int AS seats
    FROM registrations r
    LEFT JOIN orders o ON o.id = r.order_id
    WHERE r.event_id = ${eventId}::uuid
      AND r.status = 'REGISTERED'
      AND r.payment_status IN ('NOT_REQUIRED', 'PENDING', 'PAID')
  `);
  return Number(rows[0]?.seats || 0);
}

function save(client, prior, data) {
  if (prior) return client.registration.update({ where: { id: prior.id }, data });
  return client.registration.create({ data });
}

async function findMine(participantId, filters = {}) {
  const contains = filters.q ? { contains: filters.q, mode: 'insensitive' } : undefined;
  const where = {
    participantId,
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.registrationId ? { id: filters.registrationId } : {}),
    ...(contains
      ? {
          OR: [
            { firstName: contains },
            { lastName: contains },
            { emailSnapshot: contains },
            { event: { title: contains } },
          ],
        }
      : {}),
  };
  const [registrations, total] = await Promise.all([
    prisma.registration.findMany({
      where,
      include: mineInclude,
      orderBy: { registeredAt: 'desc' },
      skip: ((filters.page || 1) - 1) * (filters.limit || 100),
      take: filters.limit || 100,
    }),
    prisma.registration.count({ where }),
  ]);
  return { registrations, total };
}

function findOwnedForCancellation(id, participantId) {
  return prisma.registration.findFirst({
    where: { id, participantId },
    include: { event: true },
  });
}

function lockEventForCancellation(client, eventId) {
  return client.$queryRaw`SELECT id, event_date, registration_deadline, status FROM events WHERE id = ${eventId}::uuid FOR UPDATE`;
}

function cancel(client, id, participantId, reason = null) {
  return client.registration.updateMany({
    where: { id, participantId, status: 'REGISTERED' },
    data: { status: 'CANCELLED', cancelledAt: new Date(), cancellationReason: reason },
  });
}

function findById(id) {
  return prisma.registration.findUnique({ where: { id } });
}

function findForEventNotifications(eventId) {
  return prisma.registration.findMany({
    where: { eventId, status: 'REGISTERED' },
    select: { id: true, participantId: true },
  });
}

function findForSearch(where, take = 8, select) {
  return prisma.registration.findMany({
    where,
    take,
    orderBy: { registeredAt: 'desc' },
    select,
  });
}

function findForParticipantDashboard(participantId) {
  return prisma.registration.findMany({
    where: { participantId },
    include: { event: true },
    orderBy: { registeredAt: 'desc' },
  });
}

function findForAttendance(id, eventId, organizerId) {
  return prisma.registration.findFirst({
    where: { id, eventId, event: { organizerId } },
    include: { event: { select: { title: true } } },
  });
}

function updateAttendance(client, id, attendance) {
  return client.registration.update({ where: { id }, data: { attendance } });
}

function findForFeedback(eventId, participantId) {
  return prisma.registration.findFirst({
    where: { eventId, participantId, status: 'REGISTERED' },
    include: {
      event: { select: { id: true, title: true, eventDate: true, endAt: true, organizerId: true } },
    },
  });
}

module.exports = {
  lockEventForRegistration,
  findPrior,
  countActive,
  save,
  findMine,
  findOwnedForCancellation,
  lockEventForCancellation,
  cancel,
  findById,
  findForEventNotifications,
  findForSearch,
  findForParticipantDashboard,
  findForAttendance,
  updateAttendance,
  findForFeedback,
};
