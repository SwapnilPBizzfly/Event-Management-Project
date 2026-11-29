'use strict';

const registrationRepository = require('../repositories/registrationRepository');
const eventRepository = require('../repositories/eventRepository');
const activityLogRepository = require('../repositories/activityLogRepository');
const notificationService = require('./notificationService');
const { prisma } = require('../config/prisma');
const { httpError } = require('../utils/httpError');
const { notifySafely } = require('../utils/notify');
const { isParticipant } = require('../utils/roles');

async function registerForEvent(eventId, participantId, registrationData = {}) {
  return prisma.$transaction(async (tx) => {
    const events = await registrationRepository.lockEventForRegistration(tx, eventId);
    const event = events[0];
    if (!event) throw httpError(404, 'Event not found');
    if (!['APPROVED', 'PUBLISHED'].includes(event.status)) {
      throw httpError(409, 'This event is not open for registration yet');
    }
    if (event.event_date <= new Date() || (event.registration_deadline && event.registration_deadline <= new Date())) {
      throw httpError(400, 'Registration for this event is closed');
    }
    const prior = await registrationRepository.findPrior(tx, eventId, participantId);
    if (prior?.status === 'REGISTERED') throw httpError(409, 'You are already registered for this event');
    const count = await registrationRepository.countActive(tx, eventId);
    if (count >= event.capacity) throw httpError(409, 'This event has reached its capacity');

    // Re-registering reuses the historical row but starts a fresh lifecycle.
    const snapshot = {
      ...registrationData,
      status: 'REGISTERED',
      registeredAt: new Date(),
      cancelledAt: null,
      cancellationReason: null,
    };
    const registration = await registrationRepository.save(
      tx,
      prior,
      prior ? { ...snapshot } : { eventId, participantId, ...snapshot },
    );
    await activityLogRepository.create(
      {
        adminId: event.organizer_id,
        action: prior ? 'REGISTRATION_REACTIVATED' : 'REGISTRATION_CREATED',
        description: `${registrationData.firstName} ${registrationData.lastName} registered for ${event.title}.`,
      },
      tx,
    );
    return registration;
  });
}

async function create(eventId, user, input) {
  // Defence in depth: routes already require PARTICIPANT, but the service
  // refuses organizer/platform accounts even when called directly.
  if (!isParticipant(user?.role)) throw httpError(403, 'Only participants can register for events');
  // Any monetized event — including legacy collectMoney events and drafts —
  // must go through checkout. Otherwise the stored price could be bypassed.
  const monetization = await prisma.event.findUnique({
    where: { id: eventId },
    select: { collectMoney: true, amountPerPerson: true },
  });
  if (!monetization) throw httpError(404, 'Event not found');
  const ticketCount = await prisma.ticketCategory.count({ where: { eventId } });
  if (ticketCount || monetization.collectMoney || Number(monetization.amountPerPerson || 0) > 0) {
    throw httpError(409, 'This event uses paid tickets. Choose a ticket and continue to checkout.');
  }
  const registration = await registerForEvent(eventId, user.id, {
    firstName: input.firstName,
    lastName: input.lastName,
    emailSnapshot: input.email,
    mobile: input.mobile,
    gender: input.gender || null,
    organization: input.organization || null,
    designation: input.designation || null,
    specialRequirements: input.specialRequirements || null,
  });
  const event = await eventRepository.findEventSummary(eventId);
  if (event) {
    await Promise.all([
      notifySafely(notificationService.createNotification({
        userId: event.organizerId,
        eventId,
        registrationId: registration.id,
        type: 'REGISTRATION',
        title: 'New Registration',
        message: `A new participant registered for ${event.title}.`,
      })),
      notifySafely(notificationService.createNotification({
        userId: user.id,
        eventId,
        registrationId: registration.id,
        type: 'REGISTRATION',
        title: 'Registration Successful',
        message: `Your registration for ${event.title} has been confirmed.`,
      })),
    ]);
  }
  return registration;
}

async function mine(user, query = {}) {
  const result = await registrationRepository.findMine(user.id, query);
  return {
    registrations: result.registrations,
    pagination: {
      page: query.page || 1,
      limit: query.limit || 100,
      total: result.total,
    },
  };
}

async function cancel(registrationId, user, reason = null) {
  if (!isParticipant(user?.role)) throw httpError(403, 'Only participants can cancel their registrations');
  const item = await registrationRepository.findOwnedForCancellation(registrationId, user.id);
  if (!item) throw httpError(404, 'Registration not found');
  if (item.status === 'CANCELLED') throw httpError(409, 'Registration is already cancelled');
  if (item.paymentStatus && item.paymentStatus !== 'NOT_REQUIRED') {
    throw httpError(409, item.paymentStatus === 'PENDING'
      ? 'Cancel the pending order from Payments instead.'
      : 'Paid registrations are cancelled through the refund flow.');
  }

  const result = await prisma.$transaction(async (tx) => {
    const rows = await registrationRepository.lockEventForCancellation(tx, item.eventId);
    const event = rows[0];
    const now = new Date();
    if (
      !event
      || event.status === 'CANCELLED'
      || event.event_date <= now
      || (event.registration_deadline && event.registration_deadline <= now)
      || event.event_date.getTime() - now.getTime() < 86_400_000
    ) {
      throw httpError(409, 'Registration cancellation closes 24 hours before the event starts.');
    }
    const cancelled = await registrationRepository.cancel(
      tx,
      item.id,
      user.id,
      reason ? String(reason).trim().slice(0, 500) : null,
    );
    if (cancelled.count) {
      await activityLogRepository.create(
        {
          adminId: item.event.organizerId,
          action: 'REGISTRATION_CANCELLED',
          description: `${user.name} cancelled a registration for ${item.event.title}.`,
        },
        tx,
      );
    }
    return cancelled;
  });
  if (!result.count) throw httpError(409, 'Registration is already cancelled');

  await Promise.all([
    notifySafely(notificationService.createNotification({
      userId: item.event.organizerId,
      eventId: item.eventId,
      registrationId: item.id,
      type: 'REGISTRATION_CANCELLED',
      title: 'Registration Cancelled',
      message: `A participant cancelled their registration for ${item.event.title}.`,
    })),
    notifySafely(notificationService.createNotification({
      userId: user.id,
      eventId: item.eventId,
      registrationId: item.id,
      type: 'REGISTRATION_CANCELLED',
      title: 'Registration Cancellation Confirmation',
      message: `Your registration for ${item.event.title} has been cancelled.`,
    })),
  ]);
  return registrationRepository.findById(item.id);
}

module.exports = { registerForEvent, create, mine, cancel };
