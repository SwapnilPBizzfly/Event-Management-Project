'use strict';

const { prisma } = require('../config/prisma');

function findForOrganizer(organizerId, client = prisma) {
  return client.feedback.findMany({
    where: { event: { organizerId } },
    include: {
      user: { select: { name: true, email: true } },
      event: { select: { id: true, title: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
}

function countForOrganizer(organizerId, client = prisma) {
  return client.feedback.count({ where: { event: { organizerId } } });
}

function findForParticipant(eventId, userId, client = prisma) {
  return client.feedback.findFirst({ where: { eventId, userId }, select: { id: true } });
}

function create(data, client = prisma) {
  return client.feedback.create({
    data,
    include: {
      user: { select: { name: true, email: true } },
      event: { select: { id: true, title: true } },
    },
  });
}

module.exports = { findForOrganizer, countForOrganizer, findForParticipant, create };
