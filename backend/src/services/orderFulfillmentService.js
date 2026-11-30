'use strict';

const { Prisma } = require('@prisma/client');
const { prisma } = require('../config/prisma');
const activityLogRepository = require('../repositories/activityLogRepository');
const ticketGenerationService = require('./ticketGenerationService');
const documentService = require('./documentService');
const notificationService = require('./notificationService');
const emailService = require('./emailService');
const { notifySafely } = require('../utils/notify');
const { httpError } = require('../utils/httpError');
const { toMinorUnits } = require('../utils/money');
const { formatDate, randomCode } = require('../utils/ticketArtifacts');

const orderInclude = {
  event: true,
  participant: { select: { id: true, name: true, email: true, mobile: true } },
  ticketCategory: { select: { id: true, name: true, code: true, kind: true } },
  payments: true,
  documents: true,
  registrations: { include: { digitalTickets: true } },
};

function methodOf(entity = {}) {
  const method = String(entity.method || '').toLowerCase();
  if (method.includes('upi')) return 'UPI';
  if (method.includes('card')) return 'CARD';
  if (method.includes('netbank') || method.includes('net_banking')) return 'NETBANKING';
  if (method.includes('wallet')) return 'WALLET';
  if (method.includes('emi')) return 'EMI';
  return 'UNKNOWN';
}

function emailContext(order, event, registration, ticket, payment) {
  return {
    event: {
      title: event.title,
      eventDate: formatDate(event.eventDate),
      venueName: event.venueName || event.location,
      location: event.location,
    },
    details: {
      firstName: registration?.firstName,
      lastName: registration?.lastName,
    },
    registrationNumber: registration?.registrationNumber,
    orderNumber: order.orderNumber,
    ticketNumber: ticket?.ticketNumber,
    amount: `${order.currency} ${Number(order.total).toFixed(2)}`,
    transactionId: payment?.gatewayPaymentId,
    method: payment?.method,
    receiptNumber: order.documents?.find((item) => item.type === 'RECEIPT')?.number,
  };
}

async function sideEffects(result) {
  const { order, event, registrations, tickets, payment, organizer } = result;
  const registration = registrations[0];
  const ticket = tickets[0];
  const context = emailContext(order, event, registration, ticket, payment);
  const free = Number(order.total) === 0;
  const tasks = [
    notifySafely(notificationService.createNotification({
      userId: order.participantId,
      eventId: event.id,
      registrationId: registration?.id,
      type: 'REGISTRATION',
      title: 'Registration Confirmed',
      message: `Your registration for ${event.title} is confirmed. Registration ID: ${registration?.registrationNumber || order.orderNumber}.`,
    })),
    notifySafely(notificationService.createNotification({
      userId: event.organizerId,
      eventId: event.id,
      registrationId: registration?.id,
      type: 'REGISTRATION',
      title: 'New Confirmed Registration',
      message: `${order.participant.name} now has a confirmed registration for ${event.title}.`,
    })),
    emailService.queueSafely(null, order.participant.email, 'REGISTRATION_CONFIRMED', context),
  ];
  if (!free && payment) {
    tasks.push(emailService.queueSafely(null, order.participant.email, 'PAYMENT_SUCCESS', context));
  }
  if (organizer?.email) {
    tasks.push(emailService.queueSafely(null, organizer.email, 'ORGANIZER_NOTICE', {
      ...context,
      subject: `New confirmed registration — ${event.title}`,
      message: `${order.participant.name} registered${free ? '' : ' and paid'} for ${event.title}.`,
    }));
  }
  await Promise.all(tasks);
}

// The single trusted transition from a pending order to a confirmed
// registration. Called only after signature + gateway status verification, or
// for explicitly free tickets. Safe to call twice for the same payment.
async function confirmInTransaction(tx, orderId, { gatewayPayment = null, channel = 'API', isFree = false } = {}) {
  // Lock the order row so concurrent webhook + browser callbacks cannot both
  // issue tickets or send confirmations.
  const locked = await tx.$queryRaw(Prisma.sql`SELECT id FROM orders WHERE id = ${orderId}::uuid FOR UPDATE`);
  if (!locked.length) throw httpError(404, 'Order not found');
  const order = await tx.order.findUnique({ where: { id: orderId }, include: orderInclude });
  if (!order) throw httpError(404, 'Order not found');
  if (order.status === 'PAID') {
    return {
      duplicate: true,
      order,
      registrations: order.registrations,
      tickets: order.registrations.flatMap((row) => row.digitalTickets),
      documents: order.documents,
      event: order.event,
      organizer: null,
    };
  }
  if (!['CREATED', 'PENDING'].includes(order.status)) throw httpError(409, 'This order can no longer be confirmed.');
  if (!isFree && order.expiresAt && order.expiresAt <= new Date()) {
    throw httpError(409, 'This payment order has expired. Start a new registration.');
  }

  let payment = null;
  if (!isFree) {
    if (!gatewayPayment) throw httpError(400, 'Verified payment details are required.');
    if (String(gatewayPayment.status || '').toLowerCase() !== 'captured') {
      throw httpError(409, 'The payment has not been captured.');
    }
    if (Number(gatewayPayment.amount) !== toMinorUnits(order.total)) {
      throw httpError(409, 'The payment amount does not match this order.');
    }
    if (String(gatewayPayment.currency || order.currency).toUpperCase() !== String(order.currency).toUpperCase()) {
      throw httpError(409, 'The payment currency does not match this order.');
    }
    if (Number(gatewayPayment.amount_refunded || 0) > 0
      || ['refunded', 'partial_refund'].includes(String(gatewayPayment.refund_status || '').toLowerCase())) {
      throw httpError(409, 'This payment has already been refunded.');
    }
    const prior = await tx.payment.findUnique({ where: { gatewayPaymentId: gatewayPayment.id } });
    if (prior && prior.orderId !== order.id) throw httpError(409, 'Payment already belongs to another order.');
    const paymentData = {
      orderId: order.id,
      gatewayPaymentId: gatewayPayment.id,
      status: 'CAPTURED',
      amount: Number(gatewayPayment.amount) / 100,
      currency: String(gatewayPayment.currency || order.currency).toUpperCase(),
      method: methodOf(gatewayPayment),
      bankReference: gatewayPayment.bank_reference || gatewayPayment.bankref || null,
      paidAt: new Date(),
      verifiedAt: new Date(),
      verificationChannel: channel,
    };
    payment = prior
      ? await tx.payment.update({ where: { id: prior.id }, data: paymentData })
      : await tx.payment.create({ data: paymentData });
  }

  const claimed = await tx.order.updateMany({
    where: { id: order.id, status: { in: ['CREATED', 'PENDING'] } },
    data: { status: 'PAID', paidAt: new Date(), gatewayOrderId: gatewayPayment?.order_id || order.gatewayOrderId, failureReason: null },
  });
  if (!claimed.count) throw httpError(409, 'This order can no longer be confirmed.');
  const updatedOrder = await tx.order.findUnique({ where: { id: order.id }, include: orderInclude });

  const rows = await tx.registration.findMany({ where: { orderId: order.id } });
  const registrations = [];
  for (const row of rows) {
    registrations.push(await tx.registration.update({
      where: { id: row.id },
      data: {
        status: 'REGISTERED',
        paymentStatus: isFree ? 'NOT_REQUIRED' : 'PAID',
        confirmedAt: new Date(),
        registrationNumber: row.registrationNumber || `${order.event.title.slice(0, 3).toUpperCase()}-${Date.now().toString(36).toUpperCase()}-${randomCode(4)}`,
      },
    }));
  }

  const settings = await tx.platformSettings.findUnique({ where: { id: 'platform' } });
  const tickets = [];
  for (const registration of registrations) {
    tickets.push(...await ticketGenerationService.issueMany(tx, registration, order.event, settings, order.quantity));
  }
  const documents = isFree
    ? []
    : await documentService.createForOrder(tx, updatedOrder, settings, payment, { ...order.event, taxLabel: order.event.taxLabel });

  await activityLogRepository.create({
    adminId: order.event.organizerId,
    actorId: order.participantId,
    actorRole: 'PARTICIPANT',
    eventId: order.eventId,
    registrationId: registrations[0]?.id || null,
    orderId: order.id,
    paymentId: payment?.id || null,
    action: isFree ? 'FREE_REGISTRATION_CONFIRMED' : 'PAYMENT_VERIFIED',
    activityType: isFree ? 'REGISTRATION_CONFIRMED' : 'PAYMENT_SUCCESSFUL',
    status: isFree ? 'CONFIRMED' : 'SUCCESSFUL',
    description: `${isFree ? 'Free registration' : 'Payment'} confirmed for order ${order.orderNumber}.`,
    entityType: 'ORDER',
    entityId: order.id,
    metadata: { orderNumber: order.orderNumber, amount: String(order.total), channel, seats: order.quantity },
    dedupeKey: `order-confirmed:${order.id}`,
  }, tx);

  const organizer = await tx.user.findUnique({
    where: { id: order.event.organizerId },
    select: { email: true },
  });
  return {
    duplicate: false,
    order: updatedOrder,
    registrations,
    tickets,
    documents,
    payment,
    event: order.event,
    organizer,
  };
}

async function confirmOrder(orderId, options = {}) {
  const result = await prisma.$transaction((tx) => confirmInTransaction(tx, orderId, options));
  if (!result.duplicate) await sideEffects(result);
  return result;
}

function view(result) {
  const order = result.order;
  return {
    order: {
      id: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      quantity: order.quantity,
      subtotal: Number(order.subtotal).toFixed(2),
      discount: Number(order.discount).toFixed(2),
      tax: Number(order.tax).toFixed(2),
      total: Number(order.total).toFixed(2),
      currency: order.currency,
      createdAt: order.createdAt,
      paidAt: order.paidAt,
    },
    registrations: result.registrations.map((row) => ({ id: row.id, registrationNumber: row.registrationNumber, paymentStatus: row.paymentStatus, confirmedAt: row.confirmedAt })),
    tickets: result.tickets.map((ticket) => ({ id: ticket.id, seatNumber: ticket.seatNumber, ticketNumber: ticket.ticketNumber, qrToken: ticket.qrToken, status: ticket.status })),
    documents: result.documents.map((document) => documentService.toViewModel(document)),
    payment: result.payment ? {
      id: result.payment.id,
      transactionId: result.payment.gatewayPaymentId,
      amount: Number(result.payment.amount).toFixed(2),
      method: result.payment.method,
      status: result.payment.status,
      paidAt: result.payment.paidAt,
    } : null,
  };
}

module.exports = { confirmOrder, confirmInTransaction, sideEffects, view, methodOf };
