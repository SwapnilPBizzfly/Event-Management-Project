'use strict';

const { prisma } = require('../config/prisma');
const { ACTIVE_PAYMENT_STATUSES } = require('../utils/capacity');
const { organizerHistoryWhere } = require('./activityLogRepository');

const ACTIVE_STATUSES = [...ACTIVE_PAYMENT_STATUSES];

// Only the columns the dashboard actually renders are selected. Registration
// capacity still uses seat quantities; all headline registration counts use
// the registration rows themselves.
const dashboardRegistrationSelect = {
  id: true,
  participantId: true,
  paymentStatus: true,
  quantity: true,
  registeredAt: true,
  status: true,
  order: { select: { quantity: true } },
};

function scopedRegistrationWhere(organizerId, range = {}) {
  return { event: { organizerId }, ...range };
}

function registrationStats(organizerId, range = {}) {
  const where = scopedRegistrationWhere(organizerId, range);
  return prisma.$transaction([
    prisma.registration.groupBy({
      by: ['status', 'paymentStatus'],
      where,
      _count: { _all: true },
    }),
    prisma.registration.findMany({
      where: { ...where, status: 'REGISTERED', paymentStatus: { in: ACTIVE_STATUSES } },
      distinct: ['participantId'],
      select: { participantId: true },
    }),
  ]).then(([groups, participants]) => ({ groups, participants }));
}

function eventsForDashboard(organizerId, range = {}) {
  return prisma.event.findMany({
    where: { organizerId, ...range },
    orderBy: { eventDate: 'asc' },
    include: { registrations: { select: dashboardRegistrationSelect } },
  });
}

function recentRegistrations(organizerId, range = {}, take = 8) {
  return prisma.registration.findMany({
    where: scopedRegistrationWhere(organizerId, range),
    orderBy: { registeredAt: 'desc' },
    take,
    include: {
      event: { select: { id: true, title: true, eventDate: true } },
      participant: { select: { name: true, email: true } },
    },
  });
}

function recentEvents(organizerId, range = {}, take = 5) {
  return prisma.event.findMany({
    where: { organizerId, ...range },
    orderBy: { eventDate: 'desc' },
    take,
    select: {
      id: true,
      title: true,
      eventDate: true,
      endAt: true,
      status: true,
      eventType: true,
      venueName: true,
      city: true,
      capacity: true,
    },
  });
}

function upcomingEvents(organizerId, from, take = 5) {
  return prisma.event.findMany({
    where: {
      organizerId,
      status: { notIn: ['CANCELLED', 'REJECTED', 'COMPLETED'] },
      eventDate: { gte: from },
    },
    orderBy: { eventDate: 'asc' },
    take,
    select: {
      id: true,
      title: true,
      eventDate: true,
      endAt: true,
      eventType: true,
      venueName: true,
      city: true,
      capacity: true,
    },
  });
}

function feedbackCount(organizerId, range = {}) {
  return prisma.feedback.count({ where: { event: { organizerId }, ...range } });
}

function activitySummary(organizerId, take = 8) {
  // Match the organizer history page: logs are visible when they are owned by
  // the organizer or attached to one of their events.
  const where = organizerHistoryWhere({ organizerId, includeTestData: false });
  return prisma.$transaction([
    prisma.activityLog.findMany({ where, orderBy: { createdAt: 'desc' }, take }),
    prisma.activityLog.count({ where }),
  ]).then(([activities, count]) => ({ activities, count }));
}

module.exports = {
  registrationStats,
  eventsForDashboard,
  recentRegistrations,
  recentEvents,
  upcomingEvents,
  feedbackCount,
  activitySummary,
};
