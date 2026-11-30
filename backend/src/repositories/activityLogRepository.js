'use strict';

const { prisma } = require('../config/prisma');
const { logActivity } = require('../services/activityLogService');

// All writes go through the central service so legacy call sites automatically
// get canonical activity types, relationships, statuses and server timestamps.
function create(data, client = prisma) {
  return logActivity(data, client);
}

function findMany(where, take, client = prisma) {
  return client.activityLog.findMany({ where, orderBy: { createdAt: 'desc' }, take });
}

function search(where, take = 8, select) {
  return prisma.activityLog.findMany({ where, take, orderBy: { createdAt: 'desc' }, select });
}

function count(where, client = prisma) {
  return client.activityLog.count({ where });
}

function deleteMany(where, client = prisma) {
  return client.activityLog.deleteMany({ where });
}

const HISTORY_INCLUDE = Object.freeze({
  actor: { select: { id: true, name: true, role: true } },
  admin: { select: { id: true, name: true, role: true } },
  event: { select: { id: true, title: true, eventType: true, location: true, venueName: true } },
  registration: { select: { id: true, registrationNumber: true } },
  order: { select: { id: true, orderNumber: true } },
  payment: { select: { id: true, gatewayPaymentId: true } },
});

function organizerHistoryWhere(filters) {
  const {
    organizerId,
    search = '',
    eventId = '',
    activityType = '',
    status = '',
    from = null,
    to = null,
    includeTestData = false,
  } = filters;
  const conditions = [
    // A log is visible when the actor is the organizer or it belongs to an
    // event the organizer owns. JWT identity comes from the controller, not
    // from a client-supplied organizer_id.
    { OR: [{ adminId: organizerId }, { event: { organizerId } }] },
  ];
  if (!includeTestData) conditions.push({ isTestData: false });
  if (eventId) conditions.push({ eventId });
  if (activityType) conditions.push({ activityType: { equals: activityType, mode: 'insensitive' } });
  if (status) conditions.push({ status: { equals: status, mode: 'insensitive' } });
  if (from || to) {
    const createdAt = {};
    if (from) createdAt.gte = from;
    if (to) createdAt.lte = to;
    conditions.push({ createdAt });
  }
  const text = String(search || '').trim();
  if (text) {
    conditions.push({ OR: [
      { activityType: { contains: text, mode: 'insensitive' } },
      { action: { contains: text, mode: 'insensitive' } },
      { description: { contains: text, mode: 'insensitive' } },
      { actor: { name: { contains: text, mode: 'insensitive' } } },
      { admin: { name: { contains: text, mode: 'insensitive' } } },
      { event: { title: { contains: text, mode: 'insensitive' } } },
    ] });
  }
  return { AND: conditions };
}

function findOrganizerHistory(filters, client = prisma) {
  const { page = 1, limit = 20 } = filters;
  return client.activityLog.findMany({
    where: organizerHistoryWhere(filters),
    include: HISTORY_INCLUDE,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    skip: (page - 1) * limit,
    take: limit,
  });
}

function countOrganizerHistory(filters, client = prisma) {
  return client.activityLog.count({ where: organizerHistoryWhere(filters) });
}

module.exports = {
  create,
  findMany,
  search,
  count,
  deleteMany,
  organizerHistoryWhere,
  findOrganizerHistory,
  countOrganizerHistory,
};
