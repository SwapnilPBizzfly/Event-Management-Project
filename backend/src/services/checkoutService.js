'use strict';

const { Prisma } = require('@prisma/client');
const { prisma } = require('../config/prisma');
const gateway = require('../config/gateway');
const orderRepository = require('../repositories/orderRepository');
const ticketRepository = require('../repositories/ticketRepository');
const registrationRepository = require('../repositories/registrationRepository');
const activityLogRepository = require('../repositories/activityLogRepository');
const notificationService = require('./notificationService');
const emailService = require('./emailService');
const { participantInput } = require('../utils/participantInput');
const { computePrice } = require('./pricingService');
const { confirmInTransaction } = require('./orderFulfillmentService');
const { notifySafely } = require('../utils/notify');
const { httpError } = require('../utils/httpError');
const { toMinorUnits } = require('../utils/money');
const { serial, formatDate, randomCode } = require('../utils/ticketArtifacts');
const fulfillment = require('./orderFulfillmentService');

function storedCheckout(order) {
  if (order.status !== 'PENDING' || !order.gatewayOrderId) return null;
  return {
    provider: 'razorpay',
    keyId: gateway.publicConfig().keyId,
    orderId: order.gatewayOrderId,
    amount: toMinorUnits(order.total),
    currency: order.currency || 'INR',
    name: 'Eventora',
    description: `Registration for ${order.event?.title || 'event'}`,
    prefill: { name: order.participant?.name, email: order.participant?.email, contact: order.participant?.mobile },
  };
}

function reuseOrReject(existing, orderInput, quantity) {
  if (!existing) return null;
  if (existing.eventId !== orderInput.eventId
    || existing.ticketCategoryId !== orderInput.ticketCategoryId
    || existing.quantity !== quantity) {
    throw httpError(409, 'This checkout key belongs to a different ticket selection. Refresh checkout to start again.');
  }
  return checkoutView(existing);
}

function checkoutView(order, gatewayOrder = null) {
  const providerOrder = gatewayOrder || storedCheckout(order);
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
      expiresAt: order.expiresAt,
      eventId: order.eventId,
      ticketCategoryId: order.ticketCategoryId,
      eventTitle: order.event?.title,
      ticketType: order.ticketCategory?.name,
    },
    checkout: providerOrder ? {
      provider: 'razorpay',
      keyId: gateway.publicConfig().keyId,
      orderId: providerOrder.id,
      amount: Number(providerOrder.amount),
      currency: providerOrder.currency || order.currency,
      name: 'Eventora',
      description: `Registration for ${order.event?.title || 'event'}`,
      prefill: { name: order.participant?.name, email: order.participant?.email, contact: order.participant?.mobile },
    } : null,
    registrationId: order.registrations?.[0]?.registrationNumber || null,
  };
}

async function markFailed(orderId, reason) {
  await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id: orderId }, include: { registrations: true } });
    if (!order || ['PAID', 'REFUNDED', 'CANCELLED'].includes(order.status)) return;
    const claimed = await tx.order.updateMany({
      where: { id: orderId, status: { in: ['CREATED', 'PENDING'] } },
      data: { status: 'FAILED', failureReason: String(reason).slice(0, 500) },
    });
    if (!claimed.count) return;
    for (const registration of order.registrations) {
      if (registration.status === 'REGISTERED') {
        await tx.registration.update({
          where: { id: registration.id },
          data: { status: 'CANCELLED', paymentStatus: 'FAILED', cancelledAt: new Date(), cancellationReason: 'Payment was not completed' },
        });
      }
    }
    const event = await tx.event.findUnique({ where: { id: order.eventId }, select: { organizerId: true } });
    await activityLogRepository.create({
      adminId: event?.organizerId || null,
      actorRole: 'SYSTEM',
      eventId: order.eventId,
      orderId: order.id,
      action: 'PAYMENT_ORDER_FAILED',
      activityType: 'PAYMENT_FAILED',
      description: `Order ${order.orderNumber} failed: ${String(reason).slice(0, 200)}.`,
      entityType: 'ORDER',
      entityId: order.id,
      dedupeKey: order.idempotencyKey ? `payment-failed:${order.idempotencyKey}` : null,
    }, tx);
  });
}

async function create(user, orderInput, body) {
  const requestedQuantity = Number(orderInput.quantity);
  if (orderInput.idempotencyKey) {
    const existing = await orderRepository.findByIdempotencyKey(orderInput.idempotencyKey, user.id);
    // A terminal order is not a checkout to replay. Release its key so the
    // participant can start a fresh order with the same cart fingerprint.
    if (existing && ['FAILED', 'EXPIRED', 'CANCELLED', 'REFUNDED'].includes(existing.status)) {
      await prisma.order.update({ where: { id: existing.id }, data: { idempotencyKey: null } });
    } else {
      const reusable = reuseOrReject(existing, orderInput, requestedQuantity);
      if (reusable) return reusable;
    }
  }
  const details = participantInput(user, body);
  const settings = await prisma.platformSettings.findUnique({ where: { id: 'platform' } });
  const now = new Date();

  let prepared;
  try {
    prepared = await prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw(Prisma.sql`
        SELECT id, title, capacity, event_date, registration_deadline, registration_start_at,
               status, organizer_id, tax_rate, tax_label, description
        FROM events WHERE id = ${orderInput.eventId}::uuid FOR UPDATE
      `);
      const event = rows[0];
      if (!event) throw httpError(404, 'Event not found');
      if (!['APPROVED', 'PUBLISHED'].includes(event.status)) throw httpError(409, 'This event is not open for registration yet');
      if (event.event_date <= now) throw httpError(400, 'Registration for this event is closed');
      if (event.registration_deadline && event.registration_deadline <= now) throw httpError(400, 'Registration for this event is closed');
      if (event.registration_start_at && event.registration_start_at > now) throw httpError(400, 'Registration for this event has not opened yet');

      // Lock the category row as well as the event row. Every seat reservation
      // for this event is serialised, and the lock keeps the availability read
      // below consistent if another transaction touches this category first.
      const lockedTickets = await tx.$queryRaw`
        SELECT id FROM ticket_categories WHERE id = ${orderInput.ticketCategoryId}::uuid FOR UPDATE
      `;
      if (!lockedTickets.length) throw httpError(404, 'Ticket category not found for this event');
      const ticket = await tx.ticketCategory.findUnique({ where: { id: orderInput.ticketCategoryId } });
      if (!ticket || ticket.eventId !== event.id) throw httpError(404, 'Ticket category not found for this event');
      if (ticket.status !== 'ACTIVE') throw httpError(409, 'This ticket is not available');
      if (ticket.salesStartAt && ticket.salesStartAt > now) throw httpError(409, 'Ticket sales have not started yet.');
      if (ticket.salesEndAt && ticket.salesEndAt <= now) throw httpError(409, 'Ticket sales have ended.');

      const pending = await tx.order.findFirst({
        where: { eventId: event.id, participantId: user.id, status: { in: ['CREATED', 'PENDING'] }, expiresAt: { gt: now } },
        orderBy: { createdAt: 'desc' },
      });
      if (pending) return { existing: pending };

      const prior = await registrationRepository.findPrior(tx, event.id, user.id);
      if (prior?.status === 'REGISTERED') {
        throw httpError(409, prior.paymentStatus === 'PAID'
          ? 'You are already registered for this event.'
          : 'You already have an active registration or pending order for this event. Complete or cancel it first.');
      }

      const qty = requestedQuantity;
      const activeCount = await registrationRepository.countActive(tx, event.id);
      if (activeCount + qty > event.capacity) throw httpError(409, 'This event has reached its capacity');
      const categorySold = await ticketRepository.countSold(tx, ticket.id);
      if (ticket.quantity != null && categorySold + qty > ticket.quantity) throw httpError(409, 'This ticket category has sold out');

      // An explicit event tax rate wins; otherwise the platform default is
      // applied. Currency comes from platform settings and is stored on the
      // order so the gateway and documents use the same value.
      const taxRate = Number(event.tax_rate) > 0 ? Number(event.tax_rate) : Number(settings?.taxRate || 0);
      const currency = settings?.currency || 'INR';
      const taxLabel = event.tax_label || settings?.taxLabel || null;
      const price = computePrice(ticket, qty, taxRate, now);
      const total = Number(price.total);
      if (total > 0 && !gateway.isConfigured()) {
        throw httpError(503, 'Online payments are not configured for this deployment.');
      }

      const registrationData = {
        firstName: details.firstName,
        lastName: details.lastName,
        emailSnapshot: details.email,
        mobile: details.mobile,
        gender: details.gender || null,
        organization: details.organization || null,
        designation: details.designation || null,
        specialRequirements: details.specialRequirements || null,
        status: 'REGISTERED',
        quantity: qty,
        totalAmount: price.total,
        paymentMethod: 'ONLINE',
        paymentStatus: isFreeTicket ? 'NOT_REQUIRED' : 'PENDING',
        registeredAt: now,
        confirmedAt: isFreeTicket ? now : null,
        registrationNumber: serial(settings?.registrationPrefix || 'REG', randomCode(4)),
        ticketCategoryId: ticket.id,
        cancelledAt: null,
        cancellationReason: null,
      };
      const registration = await registrationRepository.save(
        tx,
        prior,
        prior ? registrationData : { eventId: event.id, participantId: user.id, ...registrationData },
      );

      const order = await tx.order.create({
        data: {
          orderNumber: serial('ORD'),
          eventId: event.id,
          participantId: user.id,
          ticketCategoryId: ticket.id,
          quantity: qty,
          currency,
          subtotal: price.subtotal,
          discount: price.discount,
          tax: price.tax,
          total: price.total,
          // Paid orders are marked pending in the same transaction that holds
          // seats. Free orders are confirmed in that transaction below.
          status: isFreeTicket ? 'CREATED' : 'PENDING',
          idempotencyKey: orderInput.idempotencyKey || null,
          expiresAt: isFreeTicket ? null : new Date(now.getTime() + (settings?.orderExpiryMinutes || 15) * 60_000),
          gatewayProvider: 'razorpay',
        },
      });
      await tx.registration.update({ where: { id: registration.id }, data: { orderId: order.id } });
      await activityLogRepository.create({
        adminId: event.organizer_id,
        actorId: user.id,
        actorRole: user.role,
        eventId: order.eventId,
        registrationId: registration.id,
        orderId: order.id,
        action: 'ORDER_CREATED',
        activityType: 'ORDER_CREATED',
        description: `Order ${order.orderNumber} created for ${event.title}.`,
        entityType: 'ORDER',
        entityId: order.id,
        metadata: { quantity: qty, total: price.total, pricing: price.pricing, taxRate, taxLabel, currency },
        dedupeKey: orderInput.idempotencyKey ? `order-created:${orderInput.idempotencyKey}` : null,
      }, tx);
      if (isFreeTicket) {
        const freeResult = await confirmInTransaction(tx, order.id, { isFree: true, channel: 'FREE' });
        return { freeResult, price, event, ticket };
      }
      const withRelations = await tx.order.findUnique({
        where: { id: order.id },
        include: { event: true, participant: true, ticketCategory: true, registrations: true },
      });
      return { order: withRelations, price, event, ticket };
    });
  } catch (error) {
    if (error?.code === 'P2002' && orderInput.idempotencyKey) {
      const existing = await orderRepository.findByIdempotencyKey(orderInput.idempotencyKey, user.id);
      const reusable = reuseOrReject(existing, orderInput, requestedQuantity);
      if (reusable) return reusable;
    }
    throw error;
  }

  if (prepared.existing) return checkoutView(prepared.existing);

  const { order, price, event, freeResult } = prepared;
  if (freeResult) {
    await fulfillment.sideEffects(freeResult);
    return { ...checkoutView(freeResult.order), ...fulfillment.view(freeResult) };
  }

  const currency = String(order.currency || 'INR');
  let gatewayOrder;
  try {
    gatewayOrder = await gateway.createOrder({
      amount: toMinorUnits(price.total),
      currency,
      receipt: order.orderNumber,
      notes: { orderId: order.id, eventId: event.id, participantId: user.id },
    });
  } catch (error) {
    await markFailed(order.id, 'Payment gateway order could not be created');
    throw error;
  }
  await prisma.order.update({
    where: { id: order.id },
    data: { gatewayOrderId: gatewayOrder.id },
  });
  await activityLogRepository.create({
    adminId: event.organizer_id,
    actorId: user.id,
    actorRole: user.role,
    eventId: order.eventId,
    orderId: order.id,
    action: 'PAYMENT_INITIATED',
    activityType: 'PAYMENT_INITIATED',
    description: `Payment initiated for order ${order.orderNumber}.`,
    entityType: 'ORDER',
    entityId: order.id,
    metadata: { gatewayOrderId: gatewayOrder.id },
    dedupeKey: `payment-initiated:${order.id}`,
  });

  const context = {
    event: { title: event.title, eventDate: formatDate(event.eventDate), venueName: event.venueName || event.location, location: event.location },
    details: { firstName: details.firstName, lastName: details.lastName },
    orderNumber: order.orderNumber,
    amount: `${currency} ${Number(price.total).toFixed(2)}`,
  };
  await Promise.all([
    notifySafely(notificationService.createNotification({
      userId: user.id,
      eventId: event.id,
      type: 'REGISTRATION',
      title: 'Payment pending',
      message: `Complete the online payment to confirm your registration for ${event.title}.`,
    })),
    emailService.queueSafely(null, user.email, 'REGISTRATION_PENDING', context),
  ]);

  return checkoutView({ ...order, status: 'PENDING' }, gatewayOrder);
}

function latestPayment(order) {
  return Array.isArray(order.payments) ? order.payments[0] || null : null;
}

function participantOrderView(order) {
  const base = checkoutView(order).order;
  const payment = latestPayment(order);
  return {
    ...base,
    paymentDate: payment?.paidAt || payment?.verifiedAt || (order.status === 'PAID' ? order.paidAt : null),
    paymentMethod: payment?.method || null,
    transactionReference: payment?.gatewayPaymentId || null,
    paymentStatus: payment?.status || null,
  };
}

async function mine(userId, query = {}) {
  const page = Math.max(Number(query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(query.limit) || 10, 1), 50);
  const [orders, total] = await orderRepository.listForParticipant(userId, { ...query, page, limit });
  return {
    orders: orders.map(participantOrderView),
    pagination: { page, limit, total },
  };
}

async function detail(orderId, user) {
  const userId = typeof user === 'string' ? user : user?.id;
  const role = typeof user === 'object' ? user?.role : null;
  let order = await orderRepository.findOwned(orderId, userId);
  if (!order && role === 'ORGANIZER') {
    order = await prisma.order.findFirst({
      where: { id: orderId, event: { organizerId: userId } },
      include: orderRepository.ORDER_INCLUDE || undefined,
    });
    if (!order) order = await orderRepository.findById(orderId);
    if (order?.event?.organizerId !== userId) order = null;
  }
  if (!order) throw httpError(404, 'Order not found');
  const full = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      event: true,
      ticketCategory: true,
      participant: { select: { id: true, name: true, email: true, mobile: true } },
      payments: { orderBy: { createdAt: 'desc' } },
      documents: true,
      registrations: { include: { digitalTickets: true, ticketCategory: true } },
    },
  });
  const refunds = await prisma.refund.findMany({
    where: { orderId },
    orderBy: { createdAt: 'desc' },
    select: { id: true, amount: true, status: true, reason: true, gatewayRefundId: true, createdAt: true, processedAt: true, failureReason: true },
  });
  const refundedAmount = refunds.filter((r) => r.status === 'PROCESSED').reduce((sum, r) => sum + Number(r.amount || 0), 0);
  const captured = full.payments.find((p) => ['CAPTURED', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(p.status));
  const refundableAmount = captured ? Math.max(Number(captured.amount) - refundedAmount - refunds.filter((r) => ['PENDING', 'PROCESSING'].includes(r.status)).reduce((s, r) => s + Number(r.amount || 0), 0), 0) : 0;
  return {
    ...checkoutView(full).order,
    gatewayOrderId: full.gatewayOrderId,
    failureReason: full.failureReason,
    refundedAmount: refundedAmount.toFixed(2),
    refundableAmount: refundableAmount.toFixed(2),
    payments: full.payments.map((payment) => ({
      id: payment.id,
      transactionId: payment.gatewayPaymentId,
      status: payment.status,
      amount: Number(payment.amount).toFixed(2),
      method: payment.method,
      errorCode: payment.errorCode,
      errorMessage: payment.errorMessage,
      paidAt: payment.paidAt,
      createdAt: payment.createdAt,
    })),
    refunds: refunds.map((refund) => ({
      id: refund.id,
      amount: Number(refund.amount).toFixed(2),
      status: refund.status,
      reason: refund.reason,
      transactionId: refund.gatewayRefundId,
      createdAt: refund.createdAt,
      processedAt: refund.processedAt,
      failureReason: refund.failureReason,
    })),
    documents: full.documents.map((document) => ({
      id: document.id,
      number: document.number,
      type: document.type,
      issuedAt: document.issuedAt,
      total: Number(document.total).toFixed(2),
    })),
    registrations: full.registrations.map((registration) => ({
      id: registration.id,
      registrationNumber: registration.registrationNumber,
      paymentStatus: registration.paymentStatus,
      confirmedAt: registration.confirmedAt,
      tickets: registration.digitalTickets.map((ticket) => ({
        id: ticket.id,
        seatNumber: ticket.seatNumber,
        ticketNumber: ticket.ticketNumber,
        qrToken: ticket.qrToken,
        status: ticket.status,
      })),
    })),
  };
}

module.exports = { create, mine, detail, markFailed, checkoutView };
