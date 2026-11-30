'use strict';

const registrationRepository = require('../repositories/registrationRepository');
const activityLogRepository = require('../repositories/activityLogRepository');
const notificationService = require('./notificationService');
const ticketGenerationService = require('./ticketGenerationService');
const { planFor } = require('./registrationPlanService');
const { prisma } = require('../config/prisma');
const { httpError } = require('../utils/httpError');
const { notifySafely } = require('../utils/notify');
const { isOrganizer, isParticipant } = require('../utils/roles');
const { decimal } = require('../utils/money');
const { serial, randomCode } = require('../utils/ticketArtifacts');

// One transaction owns the event row lock, the capacity check, the
// registration write and ticket issuance. Free and pay-at-venue registrations
// are the only paths allowed here; ticketed events must use checkout so no
// online payment can be silently marked successful.
async function registerForEvent(eventId, participantId, registrationData = {}, options = {}) {
  const quantity = Number(options.quantity ?? 1);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
    throw httpError(400, 'Choose between 1 and 50 seats.');
  }
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    const rows = await registrationRepository.lockEventForRegistration(tx, eventId);
    const event = rows[0];
    if (!event) throw httpError(404, 'Event not found');
    if (!['APPROVED', 'PUBLISHED'].includes(event.status)) {
      throw httpError(409, 'This event is not open for registration yet');
    }
    if (event.registration_start_at && event.registration_start_at > now) {
      throw httpError(400, 'Registration for this event has not opened yet');
    }
    if (event.event_date <= now || (event.registration_deadline && event.registration_deadline <= now)) {
      throw httpError(400, 'Registration for this event is closed');
    }

    const activeTickets = await tx.ticketCategory.count({ where: { eventId, status: 'ACTIVE' } });
    const eventTicket = await tx.eventTicket.findUnique({
      where: { eventId },
      select: { ticketType: true, price: true },
    });
    const plan = planFor(
      { collectMoney: event.collect_money, amountPerPerson: event.amount_per_person, eventTicket },
      activeTickets,
    );
    if (plan.requiresCheckout) {
      throw httpError(409, 'This event uses online tickets. Choose a ticket and continue to checkout.');
    }
    if (plan.mode === 'UNAVAILABLE') {
      throw httpError(409, plan.message);
    }

    const prior = await registrationRepository.findPrior(tx, eventId, participantId);
    if (prior?.status === 'REGISTERED') throw httpError(409, 'You are already registered for this event');
    const count = await registrationRepository.countActive(tx, eventId);
    if (count + quantity > event.capacity) {
      throw httpError(409, `Only ${Math.max(0, event.capacity - count)} seat(s) are still available.`);
    }

    const settings = await tx.platformSettings.findUnique({ where: { id: 'platform' } });
    const atVenue = plan.mode === 'AT_VENUE';
    const snapshot = {
      ...registrationData,
      status: 'REGISTERED',
      quantity,
      totalAmount: atVenue ? decimal(plan.amountPerPerson * quantity) : decimal(0),
      paymentMethod: atVenue ? 'AT_VENUE' : 'FREE',
      paymentStatus: atVenue ? 'PENDING' : 'NOT_REQUIRED',
      registrationNumber: prior?.registrationNumber || serial(settings?.registrationPrefix || 'REG', randomCode(4)),
      registeredAt: now,
      confirmedAt: atVenue ? null : now,
      cancelledAt: null,
      cancellationReason: null,
    };
    const registration = await registrationRepository.save(
      tx,
      prior,
      prior ? { ...snapshot } : { eventId, participantId, ...snapshot },
    );
    await ticketGenerationService.issueMany(tx, registration, { id: event.id, title: event.title }, settings, quantity);
    await activityLogRepository.create(
      {
        adminId: event.organizer_id,
        actorId: participantId,
        actorRole: 'PARTICIPANT',
        eventId: event.id,
        registrationId: registration.id,
        action: prior ? 'REGISTRATION_REACTIVATED' : 'REGISTRATION_CREATED',
        activityType: prior ? 'REGISTRATION_REACTIVATED' : 'REGISTRATION_CREATED',
        description: `${registrationData.firstName} ${registrationData.lastName} registered for ${event.title}.`,
      },
      tx,
    );
    return {
      registration,
      plan,
      event: { id: event.id, title: event.title, organizerId: event.organizer_id },
    };
  });
}

async function create(eventId, user, input, options = {}) {
  // Defence in depth: routes already require PARTICIPANT, but the service
  // refuses organizer/platform accounts even when called directly.
  if (!isParticipant(user?.role)) throw httpError(403, 'Only participants can register for events');
  const { registration, plan, event } = await registerForEvent(eventId, user.id, {
    firstName: input.firstName,
    lastName: input.lastName,
    emailSnapshot: input.email,
    mobile: input.mobile,
    gender: input.gender || null,
    organization: input.organization || null,
    designation: input.designation || null,
    specialRequirements: input.specialRequirements || null,
  }, options);

  const title = event?.title || 'this event';
  const atVenue = plan.mode === 'AT_VENUE';
  await Promise.all([
    notifySafely(notificationService.createNotification({
      userId: event?.organizerId,
      eventId,
      registrationId: registration.id,
      type: 'REGISTRATION',
      title: 'New Registration',
      message: atVenue
        ? `A participant reserved seats for ${title} and will pay at the venue.`
        : `A new participant registered for ${title}.`,
    })),
    notifySafely(notificationService.createNotification({
      userId: user.id,
      eventId,
      registrationId: registration.id,
      type: 'REGISTRATION',
      title: atVenue ? 'Reservation confirmed — payment pending' : 'Registration Successful',
      message: atVenue
        ? `Your seats for ${title} are reserved. Pay the organizer at the venue.`
        : `Your registration for ${title} has been confirmed.`,
    })),
  ]);
  return { registration, paymentPlan: plan };
}

function registrationView(row) {
  const { digitalTickets, participant, ticketCategory, ...registration } = row || {};
  const attendeeName = [registration?.firstName, registration?.lastName].filter(Boolean).join(' ') || participant?.name || 'Participant';
  return {
    ...registration,
    totalAmount: Number(registration?.totalAmount || 0),
    participantName: attendeeName,
    participantEmail: participant?.email || registration?.emailSnapshot || null,
    ticketCategory: ticketCategory?.name || null,
    ticketCategoryName: ticketCategory?.name || null,
    tickets: digitalTickets || [],
    imageUrl: registration?.event?.id ? `/api/events/${registration.event.id}/image` : null,
  };
}

async function mine(user, query = {}) {
  const result = await registrationRepository.findMine(user.id, query);
  return {
    registrations: result.registrations.map(registrationView),
    pagination: {
      page: query.page || 1,
      limit: query.limit || 100,
      total: result.total,
    },
  };
}

async function detail(registrationId, user) {
  if (!isParticipant(user?.role)) throw httpError(403, 'Only participants can view registrations');
  const item = await registrationRepository.findOwnedDetail(registrationId, user.id);
  if (!item) throw httpError(404, 'Registration not found');
  const { digitalTickets, ...registration } = item;
  return { registration: registrationView(registration), tickets: digitalTickets };
}

async function organizerParticipants(organizer, query = {}) {
  if (!isOrganizer(organizer?.role)) throw httpError(403, 'Only organizers can view participants');
  const result = await registrationRepository.findForOrganizer(organizer.id, query);
  return {
    ...result,
    registrations: result.registrations.map(registrationView),
    pagination: {
      page: query.page || 1,
      limit: query.limit || 10,
      total: result.total,
    },
  };
}

async function exportOrganizerParticipants(organizer, query = {}) {
  if (!isOrganizer(organizer?.role)) throw httpError(403, 'Only organizers can export participants');
  const result = await registrationRepository.findForOrganizer(
    organizer.id,
    { ...query, page: 1, limit: 10000 },
    { paginate: false },
  );
  return result.registrations.map(registrationView);
}

async function collectVenuePayment(registrationId, organizer) {
  if (!isOrganizer(organizer?.role)) throw httpError(403, 'Only organizers can collect payments');
  const item = await registrationRepository.findOwnedVenueRegistration(registrationId, organizer.id);
  if (!item) throw httpError(404, 'Venue payment registration not found');
  if (item.paymentStatus === 'PAID') throw httpError(409, 'This payment has already been collected');
  if (item.paymentStatus !== 'PENDING') throw httpError(409, 'Only a pending venue payment can be collected');

  const updated = await prisma.$transaction(async (tx) => {
    const registration = await registrationRepository.markVenuePaymentCollected(tx, registrationId);
    await activityLogRepository.create({
      adminId: organizer.id,
      actorId: organizer.id,
      actorRole: 'ORGANIZER',
      eventId: item.eventId,
      registrationId,
      action: 'PAYMENT_COLLECTED',
      activityType: 'PAYMENT_COLLECTED',
      description: `Venue payment collected for ${item.event?.title || 'an event'} (${item.registrationNumber || registrationId}).`,
      dedupeKey: `payment-collected:${registrationId}`,
    }, tx);
    return registration;
  });

  await notifySafely(notificationService.createNotification({
    userId: item.participantId,
    eventId: item.eventId,
    registrationId,
    type: 'PAYMENT',
    title: 'Payment collected at venue',
    message: `Your payment for ${item.event?.title || 'the event'} has been marked as collected.`,
  }));
  return registrationView(updated);
}

async function cancel(registrationId, user, reason = null) {
  if (!isParticipant(user?.role)) throw httpError(403, 'Only participants can cancel their registrations');
  const item = await registrationRepository.findOwnedForCancellation(registrationId, user.id);
  if (!item) throw httpError(404, 'Registration not found');
  if (item.status === 'CANCELLED') throw httpError(409, 'Registration is already cancelled');
  // Pay-at-venue reservations are not gateway orders, so participants can
  // cancel them directly. Online orders still use the payment/refund flow.
  const atVenue = item.paymentMethod === 'AT_VENUE' && !item.orderId;
  if (!atVenue && item.paymentStatus && item.paymentStatus !== 'NOT_REQUIRED') {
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
      await registrationRepository.cancelTickets(tx, item.id);
      await activityLogRepository.create(
        {
          adminId: item.event.organizerId,
          actorId: user.id,
          actorRole: user.role,
          eventId: item.eventId,
          registrationId: item.id,
          action: 'REGISTRATION_CANCELLED',
          activityType: 'REGISTRATION_CANCELLED',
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

module.exports = {
  registerForEvent,
  create,
  mine,
  detail,
  organizerParticipants,
  exportOrganizerParticipants,
  collectVenuePayment,
  cancel,
};
