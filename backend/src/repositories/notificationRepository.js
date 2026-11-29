'use strict';

const { prisma } = require('../config/prisma');

function findRecentDuplicates(client, where, select) {
  return client.notification.findMany({ where, select });
}

function create(client, data) {
  return client.notification.create({ data });
}

function createMany(client, data) {
  return client.notification.createMany({ data, skipDuplicates: true });
}

function list(userId, where, orderBy, skip, take) {
  return prisma.notification.findMany({
    where,
    include: {
      event: { select: { id: true, title: true, eventDate: true, venueName: true, location: true, status: true } },
      registration: {
        select: {
          id: true,
          status: true,
          eventId: true,
          participantId: true,
          firstName: true,
          lastName: true,
          emailSnapshot: true,
          participant: { select: { id: true, name: true, email: true } },
        },
      },
      order: { select: { id: true, status: true, orderNumber: true, eventId: true, participantId: true } },
    },
    orderBy,
    skip,
    take,
  });
}

function findNotifiedUsers(eventId, userIds, client = prisma) {
  return client.notification.findMany({
    where: { eventId, type: 'EVENT_REMINDER', userId: { in: userIds } },
    select: { userId: true },
  });
}

function count(where, client = prisma) {
  return client.notification.count({ where });
}

function updateMany(where, data, client = prisma) {
  return client.notification.updateMany({ where, data });
}

function deleteMany(where, client = prisma) {
  return client.notification.deleteMany({ where });
}

module.exports = {
  findRecentDuplicates,
  create,
  createMany,
  list,
  findNotifiedUsers,
  count,
  updateMany,
  deleteMany,
};
