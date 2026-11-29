'use strict';

const { Prisma } = require('@prisma/client');
const { prisma } = require('../config/prisma');

const userSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
  organizerStatus: true,
  organizerNote: true,
  createdAt: true,
};
const eventInclude = { organizer: { select: { id: true, name: true, email: true } }, category: true, _count: { select: { registrations: true } } };
const registrationInclude = {
  event: { select: { id: true, title: true, eventDate: true } },
  participant: { select: { id: true, name: true, email: true } },
};
const activityLogInclude = { admin: { select: { id: true, name: true, email: true } } };

function paging({ page, limit }) {
  return { skip: (page - 1) * limit, take: limit };
}

function countUsers(where, client = prisma) {
  return client.user.count({ where });
}

function findUsers(where, pagination, select = userSelect, client = prisma) {
  return client.user.findMany({ where, ...paging(pagination), orderBy: { createdAt: 'desc' }, select });
}

function findRecentUsers(client = prisma) {
  return client.user.findMany({
    where: { role: { in: ['ADMIN', 'PARTICIPANT'] } },
    orderBy: { createdAt: 'desc' },
    take: 6,
    select: userSelect,
  });
}

function findUserById(id, client = prisma) {
  return client.user.findUnique({
    where: { id },
    select: {
      ...userSelect,
      events: { include: eventInclude, orderBy: { createdAt: 'desc' } },
      registrations: {
        include: { event: { select: { id: true, title: true, eventDate: true } } },
        orderBy: { registeredAt: 'desc' },
      },
    },
  });
}

function findUserForAction(id, client = prisma) {
  return client.user.findUnique({
    where: { id },
    select: { id: true, name: true, role: true, _count: { select: { events: true } } },
  });
}

function updateUser(id, data, client = prisma) {
  return client.user.update({ where: { id }, data, select: userSelect });
}

function updateUserPublic(id, data, client = prisma) {
  return client.user.update({
    where: { id },
    data,
    select: { id: true, name: true, email: true, role: true, createdAt: true },
  });
}

function findUserWithPassword(id, client = prisma) {
  return client.user.findUnique({ where: { id } });
}

function deleteUser(id, client = prisma) {
  return client.user.delete({ where: { id } });
}

function countEvents(where, client = prisma) {
  return client.event.count({ where });
}

function findEvents(where, pagination, client = prisma) {
  return client.event.findMany({ where, include: eventInclude, ...paging(pagination), orderBy: { createdAt: 'desc' } });
}

function findRecentEvents(client = prisma) {
  return client.event.findMany({ orderBy: { createdAt: 'desc' }, take: 6, include: eventInclude });
}

function findPendingEvents(client = prisma) {
  return client.event.findMany({ where: { status: 'PENDING' }, orderBy: { createdAt: 'asc' }, take: 5, include: eventInclude });
}

function findEventForAction(id, client = prisma) {
  return client.event.findUnique({ where: { id }, select: { id: true, title: true, status: true } });
}

function updateEvent(id, data, client = prisma) {
  return client.event.update({ where: { id }, data, include: eventInclude });
}

function deleteEvent(id, client = prisma) {
  return client.event.delete({ where: { id } });
}

function countActiveRegistrations(eventId, client = prisma) {
  return client.registration.count({ where: { eventId, status: 'REGISTERED' } });
}

function countRegistrations(where = {}, client = prisma) {
  return client.registration.count({ where });
}

function findRegistrations(where, pagination, client = prisma) {
  return client.registration.findMany({
    where,
    include: registrationInclude,
    ...paging(pagination),
    orderBy: { registeredAt: 'desc' },
  });
}

function findRecentRegistrations(client = prisma) {
  return client.registration.findMany({
    orderBy: { updatedAt: 'desc' },
    take: 6,
    include: {
      event: { select: { id: true, title: true } },
      participant: { select: { id: true, name: true, email: true } },
    },
  });
}

function createActivityLog(data, client = prisma) {
  return client.activityLog.create({ data });
}

function findActivityLogs(pagination, client = prisma) {
  return client.activityLog.findMany({
    include: activityLogInclude,
    orderBy: { createdAt: 'desc' },
    ...paging(pagination),
  });
}

function findRecentActivityLogs(client = prisma) {
  return client.activityLog.findMany({
    orderBy: { createdAt: 'desc' },
    take: 8,
    include: activityLogInclude,
  });
}

function countActivityLogs(client = prisma) {
  return client.activityLog.count();
}

function findCategoriesWithCounts(client = prisma) {
  return client.eventCategory.findMany({
    include: { _count: { select: { events: true } } },
    orderBy: { name: 'asc' },
  });
}

function findCategoryReference(id, client = prisma) {
  return client.eventCategory.findUnique({ where: { id }, select: { id: true } });
}

function findCategoryForAction(id, client = prisma) {
  return client.eventCategory.findUnique({
    where: { id },
    include: { _count: { select: { events: true } } },
  });
}

function createCategory(name, client = prisma) {
  return client.eventCategory.create({ data: { name } });
}

function updateCategory(id, name, client = prisma) {
  return client.eventCategory.update({ where: { id }, data: { name } });
}

function deleteCategory(id, client = prisma) {
  return client.eventCategory.delete({ where: { id } });
}

async function analytics(start) {
  const [users, events, registrations, categories, organizers, upcoming, completed] = await Promise.all([
    prisma.$queryRaw(Prisma.sql`SELECT date_trunc('month', created_at)::date AS month, COUNT(*)::int AS count FROM users WHERE role IN ('ADMIN', 'PARTICIPANT') AND created_at >= ${start} GROUP BY 1 ORDER BY 1`),
    prisma.$queryRaw(Prisma.sql`SELECT date_trunc('month', created_at)::date AS month, COUNT(*)::int AS count FROM events WHERE created_at >= ${start} GROUP BY 1 ORDER BY 1`),
    prisma.$queryRaw(Prisma.sql`SELECT date_trunc('month', registered_at)::date AS month, COUNT(*)::int AS count FROM registrations WHERE registered_at >= ${start} GROUP BY 1 ORDER BY 1`),
    prisma.eventCategory.findMany({ select: { id: true, name: true, _count: { select: { events: true } } }, orderBy: { name: 'asc' } }),
    prisma.user.findMany({
      where: { role: 'ADMIN' },
      select: { id: true, name: true, _count: { select: { events: true } } },
      orderBy: { events: { _count: 'desc' } },
      take: 8,
    }),
    prisma.event.count({ where: { eventDate: { gte: new Date() }, status: { in: ['APPROVED', 'PUBLISHED'] } } }),
    prisma.event.count({ where: { OR: [{ eventDate: { lt: new Date() } }, { status: 'COMPLETED' }] } }),
  ]);
  return { users, events, registrations, categories, organizers, upcoming, completed };
}

async function reportData(createdAt) {
  const [users, events, registrations, organizers, categoryCounts, uncategorizedCount] = await Promise.all([
    prisma.user.findMany({
      where: { role: { in: ['ADMIN', 'PARTICIPANT'] }, createdAt },
      select: { id: true, name: true, email: true, role: true, createdAt: true },
    }),
    prisma.event.findMany({ where: { createdAt }, include: eventInclude, orderBy: { createdAt: 'desc' } }),
    prisma.registration.findMany({
      where: { registeredAt: createdAt },
      include: {
        participant: { select: { name: true, email: true } },
        event: { select: { title: true, eventDate: true } },
      },
      orderBy: { registeredAt: 'desc' },
    }),
    prisma.user.findMany({
      where: { role: 'ADMIN' },
      select: {
        id: true,
        name: true,
        email: true,
        events: { where: { createdAt }, select: { id: true, _count: { select: { registrations: true } } } },
      },
    }),
    prisma.event.groupBy({ by: ['categoryId'], where: { createdAt, categoryId: { not: null } }, _count: { _all: true } }),
    prisma.event.count({ where: { createdAt, categoryId: null } }),
  ]);
  const categoryIds = categoryCounts.map((item) => item.categoryId);
  const categoryNames = categoryIds.length
    ? await prisma.eventCategory.findMany({ where: { id: { in: categoryIds } }, select: { id: true, name: true } })
    : [];
  return { users, events, registrations, organizers, categoryCounts, categoryNames, uncategorizedCount };
}

function findPlatformSettings() {
  return prisma.platformSettings.findUnique({ where: { id: 'platform' } });
}

function upsertPlatformSettings(data, client = prisma) {
  return client.platformSettings.upsert({
    where: { id: 'platform' },
    update: data,
    create: { id: 'platform', ...data },
  });
}

function findPendingOrganizers(pagination, client = prisma) {
  return client.user.findMany({
    where: { role: 'ADMIN', organizerStatus: 'PENDING' },
    ...paging(pagination),
    orderBy: { createdAt: 'asc' },
    select: userSelect,
  });
}

function findOrganizerForAction(id, client = prisma) {
  return client.user.findFirst({
    where: { id, role: 'ADMIN' },
    select: { id: true, name: true, email: true, organizerStatus: true },
  });
}

function updateOrganizerApproval(id, data, client = prisma) {
  return client.user.update({
    where: { id },
    data,
    select: userSelect,
  });
}

function findPublicUser(id) {
  return prisma.user.findUnique({ where: { id }, select: { id: true, name: true, email: true, role: true, createdAt: true } });
}

function updatePassword(id, password) {
  return prisma.user.update({ where: { id }, data: { password } });
}

module.exports = {
  userSelect,
  eventInclude,
  countUsers,
  findUsers,
  findRecentUsers,
  findUserById,
  findUserForAction,
  updateUser,
  updateUserPublic,
  findUserWithPassword,
  deleteUser,
  countEvents,
  findEvents,
  findRecentEvents,
  findPendingEvents,
  findEventForAction,
  updateEvent,
  deleteEvent,
  countActiveRegistrations,
  countRegistrations,
  findRegistrations,
  findRecentRegistrations,
  createActivityLog,
  findActivityLogs,
  findRecentActivityLogs,
  countActivityLogs,
  findCategoriesWithCounts,
  findCategoryReference,
  findCategoryForAction,
  createCategory,
  updateCategory,
  deleteCategory,
  analytics,
  reportData,
  findPlatformSettings,
  upsertPlatformSettings,
  findPendingOrganizers,
  findOrganizerForAction,
  updateOrganizerApproval,
  findPublicUser,
  updatePassword,
};
