'use strict';

const { prisma } = require('../config/prisma');
const { lockEvent } = require('./eventRepository');
const { countActive } = require('./registrationRepository');

const detailInclude = {
  eventVenue: true,
  eventTicket: true,
  registrationSettings: true,
};

function findOwnedDetail(id, organizerId) {
  return prisma.event.findFirst({
    where: { id, organizerId },
    include: detailInclude,
  });
}

function createWithDetails(data, organizerId) {
  return prisma.$transaction(async (tx) => {
    const event = await tx.event.create({ data: { ...data.event, organizerId } });
    await tx.eventVenue.create({ data: { ...data.venue, eventId: event.id } });
    await tx.eventTicket.create({ data: { ...data.ticket, eventId: event.id } });
    await tx.eventRegistrationSettings.create({ data: { ...data.settings, eventId: event.id } });
    await tx.activityLog.create({
      data: {
        adminId: organizerId,
        action: 'EVENT_CREATED',
        description: `Created event ${event.title}.`,
        entityType: 'EVENT',
        entityId: event.id,
      },
    });
    return tx.event.findUniqueOrThrow({ where: { id: event.id }, include: detailInclude });
  });
}

// Update uses the same row lock as the legacy event form so a registration
// cannot be inserted while an organizer lowers capacity or changes a date.
function updateWithDetails(id, organizerId, data) {
  return prisma.$transaction(async (tx) => {
    const owned = await tx.event.findFirst({ where: { id, organizerId }, select: { id: true } });
    if (!owned) return null;
    const rows = await lockEvent(tx, owned.id);
    if (!rows[0] || rows[0].status === 'CANCELLED' || new Date(rows[0].event_date) <= new Date()) {
      return { locked: false };
    }
    const activeSeats = await countActive(tx, owned.id);
    if (data.event.capacity < activeSeats) {
      return { locked: true, conflict: true, activeSeats };
    }

    const event = await tx.event.update({
      where: { id: owned.id },
      data: { ...data.event, status: rows[0].status },
    });
    await tx.eventVenue.upsert({
      where: { eventId: owned.id },
      create: { ...data.venue, eventId: owned.id },
      update: data.venue,
    });
    await tx.eventTicket.upsert({
      where: { eventId: owned.id },
      create: { ...data.ticket, eventId: owned.id },
      update: data.ticket,
    });
    await tx.eventRegistrationSettings.upsert({
      where: { eventId: owned.id },
      create: { ...data.settings, eventId: owned.id },
      update: data.settings,
    });
    await tx.activityLog.create({
      data: {
        adminId: organizerId,
        action: 'EVENT_EDITED',
        description: `Updated event ${event.title}.`,
        entityType: 'EVENT',
        entityId: event.id,
      },
    });
    const updated = await tx.event.findUniqueOrThrow({ where: { id: event.id }, include: detailInclude });
    return { locked: true, event: updated };
  });
}

function findImageName(id, organizerId) {
  return prisma.event.findFirst({
    where: { id, organizerId },
    select: { imageFile: true },
  });
}

function findPublicImage(id) {
  return prisma.event.findFirst({
    where: { id, status: { in: ['APPROVED', 'PUBLISHED', 'COMPLETED'] } },
    select: { imageFile: true, imageMimeType: true },
  });
}

module.exports = {
  detailInclude,
  findOwnedDetail,
  createWithDetails,
  updateWithDetails,
  findImageName,
  findPublicImage,
};
