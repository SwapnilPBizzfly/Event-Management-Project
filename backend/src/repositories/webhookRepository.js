'use strict';

const { prisma } = require('../config/prisma');

function findByEventId(eventId) {
  return prisma.webhookEvent.findUnique({ where: { eventId } });
}

// Returns the newly inserted row, or null when this provider event has already
// been handled. Failed/stale attempts can be reclaimed so a transient gateway
// outage does not permanently lose a webhook. The unique event_id index is the
// idempotency boundary.
async function claim(data) {
  try {
    return await prisma.webhookEvent.create({ data: { ...data, status: 'RECEIVED' } });
  } catch (error) {
    if (error?.code !== 'P2002') throw error;
    const reclaimed = await prisma.webhookEvent.updateMany({
      where: {
        eventId: data.eventId,
        OR: [
          { status: { in: ['FAILED', 'IGNORED'] } },
          { status: 'RECEIVED', receivedAt: { lt: new Date(Date.now() - 5 * 60 * 1000) } },
        ],
      },
      data: { status: 'RECEIVED', payload: data.payload, error: null, processedAt: null },
    });
    return reclaimed.count ? findByEventId(data.eventId) : null;
  }
}

function mark(eventId, status, error = null) {
  return prisma.webhookEvent.update({
    where: { eventId },
    data: { status, error, processedAt: new Date() },
  });
}

module.exports = { findByEventId, claim, mark };
