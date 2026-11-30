'use strict';

const { Prisma } = require('@prisma/client');
const { prisma } = require('../config/prisma');

const ticketCategoryInclude = {
  ticketCategory: { select: { name: true, code: true, kind: true, quantity: true } },
};

const mineInclude = {
  event: { include: { organizer: { select: { name: true } } } },
  ...ticketCategoryInclude,
};

function lockEventForRegistration(client, eventId) {
  return client.$queryRaw(Prisma.sql`
    SELECT id, capacity, event_date, registration_deadline, registration_start_at,
           status, organizer_id, title, collect_money, amount_per_person
    FROM events WHERE id = ${eventId}::uuid FOR UPDATE
  `);
}

function findPrior(client, eventId, participantId) {
  return client.registration.findUnique({ where: { eventId_participantId: { eventId, participantId } } });
}

// Capacity is measured in seats, not registration rows: one order can reserve
// several seats. Legacy registrations without an order still reserve one seat.
async function countActive(client, eventId) {
  const rows = await client.$queryRaw(Prisma.sql`
    SELECT COALESCE(SUM(COALESCE(o.quantity, r.quantity, 1)), 0)::int AS seats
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
    ...(filters.eventId ? { eventId: filters.eventId } : {}),
    ...(filters.paymentStatus ? { paymentStatus: filters.paymentStatus } : {}),
    ...(filters.registrationId ? { id: filters.registrationId } : {}),
    ...(contains
      ? {
          OR: [
            { firstName: contains },
            { lastName: contains },
            { emailSnapshot: contains },
            { registrationNumber: contains },
            { event: { title: contains } },
            { event: { venueName: contains } },
            { event: { location: contains } },
            { event: { city: contains } },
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

function cancelTickets(client, registrationId) {
  return client.digitalTicket.updateMany({
    where: { registrationId, status: { in: ['VALID'] } },
    data: { status: 'CANCELLED' },
  });
}

function findById(id) {
  return prisma.registration.findUnique({ where: { id } });
}

function findOwnedDetail(id, participantId) {
  return prisma.registration.findFirst({
    where: { id, participantId },
    include: {
      event: {
        select: {
          id: true, title: true, eventDate: true, endAt: true, registrationDeadline: true,
          status: true, venueName: true, location: true, city: true,
        },
      },
      ...ticketCategoryInclude,
      digitalTickets: {
        select: { id: true, ticketNumber: true, seatNumber: true, status: true },
        orderBy: { seatNumber: 'asc' },
      },
    },
  });
}

const organizerInclude = {
  event: {
    select: {
      id: true, title: true, eventDate: true, endAt: true,
      venueName: true, location: true, city: true, status: true,
    },
  },
  participant: { select: { name: true, email: true } },
  ...ticketCategoryInclude,
  digitalTickets: {
    select: { id: true, ticketNumber: true, seatNumber: true, status: true },
    orderBy: { seatNumber: 'asc' },
  },
};

function organizerWhere(organizerId, filters = {}) {
  const contains = filters.q ? { contains: filters.q, mode: 'insensitive' } : undefined;
  return {
    event: {
      organizerId,
      ...(filters.eventId ? { id: filters.eventId } : {}),
    },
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
            { event: { title: contains } },
            { participant: { name: contains } },
            { participant: { email: contains } },
            { ticketCategory: { name: contains } },
          ],
        }
      : {}),
  };
}

async function findForOrganizer(organizerId, filters = {}, { paginate = true } = {}) {
  const where = organizerWhere(organizerId, filters);
  const page = Math.max(Number(filters.page) || 1, 1);
  const limit = Math.min(Math.max(Number(filters.limit) || 10, 1), paginate ? 100 : 10000);
  const [registrations, total, active] = await Promise.all([
    prisma.registration.findMany({
      where,
      include: organizerInclude,
      orderBy: { registeredAt: 'desc' },
      skip: paginate ? (page - 1) * limit : 0,
      take: limit,
    }),
    prisma.registration.count({ where }),
    prisma.registration.findMany({
      where: { ...where, status: 'REGISTERED' },
      select: { attendance: true },
    }),
  ]);
  return {
    registrations,
    total,
    count: active.length,
    attended: active.filter((row) => row.attendance === 'ATTENDED').length,
    notAttended: active.filter((row) => row.attendance !== 'ATTENDED').length,
  };
}

function findOwnedVenueRegistration(id, organizerId) {
  return prisma.registration.findFirst({
    where: {
      id,
      status: 'REGISTERED',
      paymentMethod: 'AT_VENUE',
      orderId: null,
      event: { organizerId },
    },
    include: {
      event: { select: { id: true, title: true, organizerId: true } },
      participant: { select: { id: true, name: true, email: true } },
    },
  });
}

function markVenuePaymentCollected(client, id) {
  return client.registration.update({
    where: { id },
    data: { paymentStatus: 'PAID', confirmedAt: new Date() },
  });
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
  cancelTickets,
  findById,
  findOwnedDetail,
  findForOrganizer,
  findOwnedVenueRegistration,
  markVenuePaymentCollected,
  findForEventNotifications,
  findForSearch,
  findForParticipantDashboard,
  findForAttendance,
  updateAttendance,
  findForFeedback,
};
