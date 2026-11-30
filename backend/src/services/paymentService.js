'use strict';

const crypto = require('node:crypto');
const { prisma } = require('../config/prisma');
const gateway = require('../config/gateway');
const orderRepository = require('../repositories/orderRepository');
const paymentRepository = require('../repositories/paymentRepository');
const webhookRepository = require('../repositories/webhookRepository');
const activityLogRepository = require('../repositories/activityLogRepository');
const fulfillment = require('./orderFulfillmentService');
const notificationService = require('./notificationService');
const emailService = require('./emailService');
const { notifySafely } = require('../utils/notify');
const { httpError } = require('../utils/httpError');
const { toMinorUnits } = require('../utils/money');
const { formatDate } = require('../utils/ticketArtifacts');

const orderInclude = {
  event: true,
  participant: { select: { id: true, name: true, email: true } },
  ticketCategory: { select: { id: true, name: true } },
  payments: true,
  documents: true,
  registrations: { include: { digitalTickets: true } },
};

function summarizePaid(order) {
  return fulfillment.view({
    order,
    registrations: order.registrations,
    tickets: order.registrations.flatMap((row) => row.digitalTickets),
    documents: order.documents,
    payment: order.payments[0] || null,
  });
}

async function refreshPaymentRefundState(tx, paymentId) {
  const payment = await tx.payment.findUnique({ where: { id: paymentId } });
  if (!payment) return { full: false, totalRefunded: 0 };
  const processed = await tx.refund.aggregate({
    where: { paymentId, status: 'PROCESSED' },
    _sum: { amount: true },
  });
  const totalRefunded = Number(processed._sum.amount || 0);
  const full = totalRefunded >= Number(payment.amount) - 0.01;
  await tx.payment.update({
    where: { id: paymentId },
    data: { status: full ? 'REFUNDED' : totalRefunded > 0 ? 'PARTIALLY_REFUNDED' : 'CAPTURED' },
  });
  return { full, totalRefunded };
}

async function verify(userId, input) {
  const order = await orderRepository.findOwned(input.orderId, userId);
  if (!order) throw httpError(404, 'Order not found');
  if (order.status === 'PAID') {
    const full = await prisma.order.findUnique({ where: { id: order.id }, include: orderInclude });
    return { ...summarizePaid(full), replay: true };
  }
  if (!['CREATED', 'PENDING'].includes(order.status)) throw httpError(409, 'This order is no longer awaiting payment.');
  if (order.gatewayOrderId !== input.razorpayOrderId) throw httpError(409, 'Payment does not belong to this order.');
  if (order.expiresAt && order.expiresAt <= new Date()) {
    await expireOrder(order.id);
    throw httpError(409, 'This payment order has expired. Please start a new registration.');
  }
  if (!gateway.verifyPaymentSignature({
    orderId: input.razorpayOrderId,
    paymentId: input.razorpayPaymentId,
    signature: input.razorpaySignature,
  })) {
    await activityLogRepository.create({
      adminId: order.event?.organizerId || null,
      actorId: userId,
      actorRole: 'PARTICIPANT',
      eventId: order.eventId,
      registrationId: order.registrations?.[0]?.id || null,
      orderId: order.id,
      action: 'PAYMENT_SIGNATURE_INVALID',
      activityType: 'PAYMENT_FAILED',
      description: `Invalid payment signature for order ${order.orderNumber}.`,
      entityType: 'ORDER',
      entityId: order.id,
    });
    throw httpError(400, 'Payment signature verification failed.');
  }

  // A frontend redirect is never trusted: the authoritative status and amount
  // are read from the provider's API before any confirmation is written.
  const providerPayment = await gateway.fetchPayment(input.razorpayPaymentId);
  if (providerPayment.order_id !== order.gatewayOrderId) throw httpError(409, 'Payment does not belong to this order.');
  const result = await fulfillment.confirmOrder(order.id, { gatewayPayment: providerPayment, channel: 'CHECKOUT_SIGNATURE' });
  return { ...fulfillment.view(result), replay: false };
}

async function recordFailure(orderId, { reason = 'Payment was not completed.', paymentId = null, errorCode = null, channel = 'CHECKOUT', userId = null } = {}) {
  // Browser-triggered failures must be ownership checked; only the signed
  // webhook path is allowed to look up an order by ID alone.
  const order = userId
    ? await orderRepository.findOwned(orderId, userId)
    : await orderRepository.findById(orderId);
  if (!order) throw httpError(404, 'Order not found');
  if (['PAID', 'REFUNDED', 'CANCELLED', 'EXPIRED'].includes(order.status)) return { ignored: true, status: order.status };
  const outcome = await prisma.$transaction(async (tx) => {
    // A late failure callback must never overwrite a verified PAID order.
    const claimed = await tx.order.updateMany({
      where: { id: orderId, status: { in: ['CREATED', 'PENDING'] } },
      data: { status: 'FAILED', failureReason: String(reason).slice(0, 500) },
    });
    if (!claimed.count) {
      const current = await tx.order.findUnique({ where: { id: orderId }, select: { status: true } });
      return { ignored: true, status: current?.status || order.status };
    }
    const registrations = await tx.registration.findMany({ where: { orderId } });
    for (const registration of registrations) {
      if (registration.status === 'REGISTERED') {
        await tx.registration.update({
          where: { id: registration.id },
          data: { status: 'CANCELLED', paymentStatus: 'FAILED', cancelledAt: new Date(), cancellationReason: String(reason).slice(0, 500) },
        });
      }
    }
    if (paymentId) {
      const existing = await tx.payment.findUnique({ where: { gatewayPaymentId: paymentId } });
      const immutable = existing && ['CAPTURED', 'REFUNDED', 'PARTIALLY_REFUNDED'].includes(existing.status);
      // A client-reported failed payment ID must never overwrite another
      // order's authoritative captured/refunded payment record.
      if (!existing) {
        await tx.payment.create({ data: {
          orderId,
          gatewayPaymentId: paymentId,
          status: 'FAILED',
          amount: Number(order.total),
          errorCode: errorCode || null,
          errorMessage: String(reason).slice(0, 500),
          verificationChannel: channel,
        } });
      } else if (existing.orderId === orderId && !immutable) {
        await tx.payment.update({ where: { id: existing.id }, data: {
          status: 'FAILED',
          errorCode: errorCode || null,
          errorMessage: String(reason).slice(0, 500),
          verificationChannel: channel,
        } });
      }
    }
    const event = await tx.event.findUnique({ where: { id: order.eventId }, select: { organizerId: true } });
    await activityLogRepository.create({
      adminId: event?.organizerId || null,
      actorRole: 'SYSTEM',
      eventId: order.eventId,
      registrationId: registrations[0]?.id || null,
      orderId,
      action: 'PAYMENT_FAILED',
      activityType: 'PAYMENT_FAILED',
      description: `Payment failed for order ${order.orderNumber}: ${String(reason).slice(0, 200)}.`,
      entityType: 'ORDER',
      entityId: orderId,
      dedupeKey: `payment-failed:${orderId}`,
    }, tx);
    return { ignored: false, status: 'FAILED' };
  });
  if (outcome.ignored) return outcome;
  const context = {
    event: { title: order.event?.title, eventDate: formatDate(order.event?.eventDate), venueName: order.event?.venueName },
    orderNumber: order.orderNumber,
    reason,
  };
  await Promise.all([
    notifySafely(notificationService.createNotification({
      userId: order.participantId,
      eventId: order.eventId,
      orderId: order.id,
      type: 'PAYMENT_FAILED',
      title: 'Payment unsuccessful',
      message: `Your payment for ${order.event?.title || 'the event'} was not completed. You can retry from your payments page.`,
    })),
    emailService.queueSafely(null, order.participant?.email, 'PAYMENT_FAILED', context),
  ]);
  return outcome;
}

async function cancelOrder(orderId, user) {
  const order = await orderRepository.findOwned(orderId, user.id);
  if (!order) throw httpError(404, 'Order not found');
  if (!['CREATED', 'PENDING'].includes(order.status)) throw httpError(409, 'This order cannot be cancelled.');
  const outcome = await prisma.$transaction(async (tx) => {
    const claimed = await tx.order.updateMany({
      where: { id: orderId, status: { in: ['CREATED', 'PENDING'] } },
      data: { status: 'CANCELLED', failureReason: 'Cancelled by participant' },
    });
    if (!claimed.count) throw httpError(409, 'This order can no longer be cancelled.');
    const registrations = await tx.registration.findMany({ where: { orderId } });
    for (const registration of registrations) {
      if (registration.status === 'REGISTERED') {
        await tx.registration.update({
          where: { id: registration.id },
          data: { status: 'CANCELLED', paymentStatus: 'FAILED', cancelledAt: new Date(), cancellationReason: 'Order cancelled by participant' },
        });
      }
    }
    await activityLogRepository.create({
      adminId: order.event?.organizerId || null,
      actorId: user.id,
      actorRole: user.role,
      eventId: order.eventId,
      registrationId: registrations[0]?.id || null,
      orderId,
      action: 'ORDER_CANCELLED',
      activityType: 'ORDER_CANCELLED',
      description: `Order ${order.orderNumber} was cancelled by the participant.`,
      entityType: 'ORDER',
      entityId: orderId,
    }, tx);
    return { status: 'CANCELLED' };
  });
  return outcome;
}

async function expireOrder(orderId) {
  const order = await orderRepository.findById(orderId);
  if (!order || !['CREATED', 'PENDING'].includes(order.status)) return null;
  const outcome = await prisma.$transaction(async (tx) => {
    const claimed = await tx.order.updateMany({
      where: { id: orderId, status: { in: ['CREATED', 'PENDING'] } },
      data: { status: 'EXPIRED', failureReason: 'Payment window expired' },
    });
    if (!claimed.count) return null;
    const registrations = await tx.registration.findMany({ where: { orderId } });
    for (const registration of registrations) {
      if (registration.status === 'REGISTERED') {
        await tx.registration.update({
          where: { id: registration.id },
          data: { status: 'CANCELLED', paymentStatus: 'FAILED', cancelledAt: new Date(), cancellationReason: 'Payment window expired' },
        });
      }
    }
    await activityLogRepository.create({
      adminId: order.event?.organizerId || null,
      actorRole: 'SYSTEM',
      eventId: order.eventId,
      registrationId: registrations[0]?.id || null,
      orderId,
      action: 'ORDER_EXPIRED',
      activityType: 'ORDER_EXPIRED',
      description: `Order ${order.orderNumber} expired before payment.`,
      entityType: 'ORDER',
      entityId: orderId,
    }, tx);
    return { ignored: false, status: 'EXPIRED' };
  });
  if (!outcome) return null;
  await Promise.all([
    notifySafely(notificationService.createNotification({
      userId: order.participantId,
      eventId: order.eventId,
      orderId: order.id,
      type: 'PAYMENT_FAILED',
      title: 'Payment window expired',
      message: `Your payment window for ${order.event?.title || 'the event'} has expired. Start a new checkout to try again.`,
    })),
    emailService.queueSafely(null, order.participant?.email, 'PAYMENT_FAILED', {
      event: { title: order.event?.title, eventDate: formatDate(order.event?.eventDate) },
      orderNumber: order.orderNumber,
      reason: 'Payment window expired before confirmation.',
    }),
  ]);
  return outcome;
}

async function expireOrders(limit = 50) {
  const expired = await orderRepository.findExpired(new Date(), limit);
  for (const order of expired) await expireOrder(order.id);
  return expired.length;
}

function webhookEventId(rawBody, eventType, entity) {
  // The x-razorpay-event-id header is not covered by the body HMAC. Deriving
  // the key from the signed body prevents a signed body replay with a new ID.
  const digest = crypto.createHash('sha256').update(rawBody).digest('hex').slice(0, 32);
  return `razorpay:${eventType}:${entity.id || 'unknown'}:${digest}`.slice(0, 200);
}

async function processWebhook(rawBody, signature) {
  if (!gateway.verifyWebhookSignature(rawBody, signature)) throw httpError(401, 'Webhook signature verification failed.');
  let body;
  try { body = JSON.parse(rawBody.toString('utf8')); } catch { throw httpError(400, 'Invalid webhook payload.'); }
  const eventType = String(body.event || '');
  const entity = body.payload?.payment?.entity || body.payload?.order?.entity || body.payload?.refund?.entity || {};
  const eventId = webhookEventId(rawBody, eventType, entity);
  const claim = await webhookRepository.claim({ eventId, eventType, payload: body });
  if (!claim) return { ignored: true, reason: 'Duplicate provider event' };

  let handled = false;
  try {
    if (eventType === 'payment.captured') {
      const providerPayment = entity.id ? await gateway.fetchPayment(entity.id) : null;
      if (providerPayment) {
        const order = await orderRepository.findByGatewayOrderId(providerPayment.order_id);
        if (order && ['CREATED', 'PENDING'].includes(order.status)) {
          await fulfillment.confirmOrder(order.id, { gatewayPayment: providerPayment, channel: 'WEBHOOK' });
          handled = true;
        }
      }
    } else if (eventType === 'order.paid') {
      const gatewayOrderId = entity.id;
      const paymentEntity = body.payload?.payment?.entity;
      if (!gatewayOrderId) throw httpError(400, 'Webhook order reference is missing.');
      const providerPayments = paymentEntity?.id
        ? [await gateway.fetchPayment(paymentEntity.id)]
        : await gateway.fetchOrderPayments(gatewayOrderId);
      const order = await orderRepository.findByGatewayOrderId(gatewayOrderId);
      const captured = providerPayments.find((row) => String(row.status).toLowerCase() === 'captured');
      if (order && captured && ['CREATED', 'PENDING'].includes(order.status)) {
        await fulfillment.confirmOrder(order.id, { gatewayPayment: captured, channel: 'WEBHOOK_ORDER_PAID' });
        handled = true;
      }
    } else if (eventType === 'payment.failed') {
      const order = entity.order_id ? await orderRepository.findByGatewayOrderId(entity.order_id) : null;
      if (order) {
        await recordFailure(order.id, {
          reason: entity.error_description || entity.error_code || 'Payment failed at the gateway.',
          paymentId: entity.id,
          errorCode: entity.error_code,
          channel: 'WEBHOOK',
        });
        handled = true;
      }
    } else if (eventType === 'refund.processed' || eventType === 'refund.failed') {
      handled = await applyRefundWebhook(entity, eventType, eventId);
    }
    await webhookRepository.mark(eventId, handled ? 'PROCESSED' : 'IGNORED');
    return { ignored: !handled, eventType };
  } catch (error) {
    await webhookRepository.mark(eventId, 'FAILED', String(error?.message || error).slice(0, 500));
    throw error;
  }
}

async function applyRefundWebhook(entity, eventType, eventId) {
  const refund = await prisma.refund.findUnique({
    where: { gatewayRefundId: entity.id },
    include: { order: { select: { eventId: true } } },
  });
  if (!refund) return false;
  let full = false;
  await prisma.$transaction(async (tx) => {
    if (eventType === 'refund.processed') {
      await tx.refund.update({
        where: { id: refund.id },
        data: { status: 'PROCESSED', processedAt: new Date(), failureReason: null },
      });
      ({ full } = await refreshPaymentRefundState(tx, refund.paymentId));
    } else {
      await tx.refund.update({
        where: { id: refund.id },
        data: { status: 'FAILED', failureReason: String(entity.failure_reason || 'Refund failed at the gateway.').slice(0, 500) },
      });
      await refreshPaymentRefundState(tx, refund.paymentId);
    }
    if (full) {
      await tx.order.update({ where: { id: refund.orderId }, data: { status: 'REFUNDED' } });
      await tx.registration.updateMany({ where: { orderId: refund.orderId }, data: { paymentStatus: 'REFUNDED' } });
      await tx.digitalTicket.updateMany({
        where: { registration: { orderId: refund.orderId } },
        data: { status: 'CANCELLED' },
      });
    }
  });
  await notifySafely(notificationService.createNotification({
    userId: refund.requestedById,
    eventId: refund.order?.eventId,
    orderId: refund.orderId,
    type: eventType === 'refund.processed' ? 'REFUND_COMPLETED' : 'REFUND_REJECTED',
    title: eventType === 'refund.processed' ? 'Refund completed' : 'Refund failed',
    message: `Refund ${refund.id} for order ${refund.orderId} was ${eventType === 'refund.processed' ? 'completed' : 'not completed'}. Provider event ${eventId}.`,
  }));
  return true;
}

async function requestRefund(requester, input) {
  const order = await orderRepository.findById(input.orderId);
  if (!order) throw httpError(404, 'Order not found');
  const owns = (requester.role === 'PARTICIPANT' && order.participantId === requester.id)
    || (requester.role === 'ORGANIZER' && order.event?.organizerId === requester.id);
  if (!owns) throw httpError(403, 'You do not have access to this order.');
  if (order.status !== 'PAID') throw httpError(409, 'Only paid orders can be refunded.');
  const payment = await paymentRepository.findLatestForOrder(order.id);
  if (!payment || payment.status !== 'CAPTURED') throw httpError(409, 'No captured payment is available for this order.');
  const settings = await prisma.platformSettings.findUnique({ where: { id: 'platform' } });

  // Lock the payment row while reserving a refund amount. Pending and
  // processing refunds count against the cap so concurrent requests cannot
  // each schedule more than the captured amount.
  let refund;
  await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw`SELECT id, amount FROM payments WHERE id = ${payment.id}::uuid FOR UPDATE`;
    if (!locked.length) throw httpError(404, 'Payment not found');
    const open = await tx.refund.findFirst({
      where: { paymentId: payment.id, status: { in: ['PENDING', 'PROCESSING'] } },
      select: { id: true },
    });
    if (open) throw httpError(409, 'A refund is already pending for this payment. Wait for it to complete.');
    const reserved = await tx.refund.aggregate({
      where: { paymentId: payment.id, status: { in: ['PENDING', 'PROCESSING', 'PROCESSED'] } },
      _sum: { amount: true },
    });
    const remaining = Number(locked[0].amount) - Number(reserved._sum.amount || 0);
    if (remaining <= 0) throw httpError(409, 'This payment has already been fully refunded.');
    const requested = Number(input.amount);
    const amount = Number.isFinite(requested) && requested > 0 ? Math.min(requested, remaining) : remaining;
    if (amount <= 0) throw httpError(400, 'Refund amount must be greater than zero.');
    refund = await tx.refund.create({
      data: {
        paymentId: payment.id,
        orderId: order.id,
        amount: amount.toFixed(2),
        reason: input.reason,
        requestedById: requester.id,
        status: 'PENDING',
      },
    });
    await activityLogRepository.create({
      adminId: order.event?.organizerId || null,
      actorId: requester.id,
      actorRole: requester.role,
      eventId: order.eventId,
      orderId: order.id,
      paymentId: payment.id,
      action: 'REFUND_REQUESTED',
      activityType: 'REFUND_REQUESTED',
      description: `Refund requested for order ${order.orderNumber}.`,
      entityType: 'REFUND',
      entityId: refund.id,
      metadata: { amount: remaining.toFixed(2) },
    }, tx);
  });
  await notifySafely(notificationService.createNotification({
    userId: order.participantId,
    eventId: order.eventId,
    orderId: order.id,
    type: 'REFUND_INITIATED',
    title: 'Refund initiated',
    message: `A refund of ${order.currency} ${Number(refund.amount).toFixed(2)} has been initiated for ${order.event?.title || 'your event'}.`,
  }));
  await emailService.queueSafely(null, order.participant?.email, 'REFUND_INITIATED', {
    event: { title: order.event?.title, eventDate: formatDate(order.event?.eventDate) },
    refundId: refund.id,
    amount: `${order.currency} ${Number(refund.amount).toFixed(2)}`,
    reason: input.reason,
  });
  // An organizer requesting a refund for their own event is the approver, so
  // the refund can be processed immediately. Participant requests wait for the
  // organizer when the platform requires approval.
  if (!settings?.refundApprovalRequired || requester.role === 'ORGANIZER') {
    return { refund: await processRefund(refund.id, requester), pendingApproval: false };
  }
  return { refund: { id: refund.id, status: 'PENDING', amount: Number(refund.amount).toFixed(2) }, pendingApproval: true };
}

async function processRefund(refundId, approver) {
  const refund = await prisma.refund.findUnique({
    where: { id: refundId },
    include: {
      payment: true,
      order: { include: { event: true, participant: { select: { id: true, email: true, name: true } } } },
    },
  });
  if (!refund) throw httpError(404, 'Refund not found');
  if (refund.order?.event?.organizerId !== approver.id) throw httpError(403, 'You do not have access to this refund.');
  if (refund.status !== 'PENDING') throw httpError(409, 'This refund has already been processed.');
  if (!refund.payment.gatewayPaymentId) throw httpError(409, 'No gateway payment reference exists for this refund.');

  // Atomically claim the request and re-check the remaining amount. Only one
  // approver can move PENDING -> PROCESSING, so parallel approvals cannot both
  // call the gateway for the same refund.
  let claimed = false;
  await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw`SELECT id, amount FROM payments WHERE id = ${refund.paymentId}::uuid FOR UPDATE`;
    if (!locked.length) throw httpError(404, 'Payment not found');
    const reserved = await tx.refund.aggregate({
      where: { paymentId: refund.paymentId, status: { in: ['PENDING', 'PROCESSING', 'PROCESSED'] } },
      _sum: { amount: true },
    });
    if (Number(reserved._sum.amount || 0) > Number(locked[0].amount) + 0.01) {
      throw httpError(409, 'This refund would exceed the captured payment amount.');
    }
    const result = await tx.refund.updateMany({
      where: { id: refundId, status: 'PENDING' },
      data: { status: 'PROCESSING', processedById: approver.id },
    });
    if (!result.count) throw httpError(409, 'This refund has already been claimed for processing.');
    claimed = true;
  });

  let gatewayRefund;
  try {
    gatewayRefund = await gateway.createRefund({
      paymentId: refund.payment.gatewayPaymentId,
      amount: toMinorUnits(refund.amount),
      notes: { refundId: refund.id, reason: refund.reason },
    });
    // Persist the provider ID before finalizing so a reconciliation job can
    // recover even if the final transaction fails after the gateway call.
    await prisma.refund.update({
      where: { id: refundId },
      data: { gatewayRefundId: gatewayRefund.id },
    });
  } catch (error) {
    if (claimed) {
      await prisma.refund.update({
        where: { id: refundId, status: 'PROCESSING' },
        data: { status: 'FAILED', failureReason: String(error?.message || error).slice(0, 500) },
      }).catch(() => {});
      await activityLogRepository.create({
        adminId: refund.order?.event?.organizerId || null,
        actorId: approver.id,
        actorRole: approver.role,
        eventId: refund.order?.eventId || null,
        orderId: refund.orderId,
        paymentId: refund.paymentId,
        action: 'REFUND_FAILED',
        activityType: 'REFUND_FAILED',
        description: `Refund ${refund.id} could not be processed.`,
        entityType: 'REFUND',
        entityId: refund.id,
      }).catch(() => {});
    }
    throw error;
  }

  const processed = await prisma.$transaction(async (tx) => {
    const updated = await tx.refund.update({
      where: { id: refundId, status: 'PROCESSING' },
      data: { status: 'PROCESSED', gatewayRefundId: gatewayRefund.id, processedById: approver.id, processedAt: new Date(), failureReason: null },
    });
    const { full } = await refreshPaymentRefundState(tx, refund.paymentId);
    if (full) {
      await tx.order.update({ where: { id: refund.orderId }, data: { status: 'REFUNDED' } });
      await tx.registration.updateMany({ where: { orderId: refund.orderId }, data: { paymentStatus: 'REFUNDED' } });
      await tx.digitalTicket.updateMany({
        where: { registration: { orderId: refund.orderId } },
        data: { status: 'CANCELLED' },
      });
    }
    await activityLogRepository.create({
      adminId: refund.order?.event?.organizerId || null,
      actorId: approver.id,
      actorRole: approver.role,
      eventId: refund.order?.eventId || null,
      orderId: refund.orderId,
      paymentId: refund.paymentId,
      action: 'REFUND_PROCESSED',
      activityType: 'REFUND_PROCESSED',
      description: `Refund ${refund.id} processed through ${gatewayRefund.id}.`,
      entityType: 'REFUND',
      entityId: refund.id,
      metadata: { amount: Number(refund.amount).toFixed(2), full },
      dedupeKey: `refund-processed:${refund.id}`,
    }, tx);
    return { ...updated, full };
  });

  await Promise.all([
    notifySafely(notificationService.createNotification({
      userId: refund.order.participantId,
      eventId: refund.order.eventId,
      orderId: refund.orderId,
      type: 'REFUND_COMPLETED',
      title: 'Refund completed',
      message: `Your refund of ${refund.order.currency} ${Number(refund.amount).toFixed(2)} has been completed.`,
    })),
    emailService.queueSafely(null, refund.order.participant?.email, 'REFUND_COMPLETED', {
      event: { title: refund.order.event?.title, eventDate: formatDate(refund.order.event?.eventDate) },
      refundId: refund.id,
      amount: `${refund.order.currency} ${Number(refund.amount).toFixed(2)}`,
    }),
  ]);
  return { id: processed.id, status: processed.status, gatewayRefundId: processed.gatewayRefundId, amount: Number(processed.amount).toFixed(2), full: processed.full };
}

async function rejectRefund(refundId, approver) {
  const refund = await prisma.refund.findUnique({
    where: { id: refundId },
    include: {
      order: {
        select: {
          participantId: true,
          eventId: true,
          orderNumber: true,
          event: { select: { organizerId: true } },
        },
      },
    },
  });
  if (!refund) throw httpError(404, 'Refund not found');
  if (refund.order?.event?.organizerId !== approver.id) throw httpError(403, 'You do not have access to this refund.');
  if (refund.status !== 'PENDING') throw httpError(409, 'Only pending refunds can be rejected.');
  const result = await prisma.refund.updateMany({
    where: { id: refundId, status: 'PENDING' },
    data: {
      status: 'FAILED',
      processedById: approver.id,
      processedAt: new Date(),
      failureReason: `Rejected by ${approver.name || 'administrator'}`,
    },
  });
  if (!result.count) throw httpError(409, 'This refund is no longer pending.');
  await activityLogRepository.create({
    adminId: approver.id,
    actorId: approver.id,
    actorRole: approver.role,
    eventId: refund.order?.eventId || null,
    orderId: refund.orderId,
    paymentId: refund.paymentId,
    action: 'REFUND_REJECTED',
    activityType: 'REFUND_REJECTED',
    description: `Refund ${refund.id} was rejected for order ${refund.order?.orderNumber}.`,
    entityType: 'REFUND',
    entityId: refund.id,
    dedupeKey: `refund-rejected:${refund.id}`,
  });
  await notifySafely(notificationService.createNotification({
    userId: refund.order?.participantId || refund.requestedById,
    eventId: refund.order?.eventId,
    orderId: refund.orderId,
    type: 'REFUND_REJECTED',
    title: 'Refund request was not approved',
    message: `Your refund request for order ${refund.order?.orderNumber} was not approved. Contact the organizer for details.`,
  }));
  return { id: refund.id, status: 'FAILED' };
}

// Recover refunds whose provider call succeeded but local finalization did not.
async function reconcileRefunds(limit = 20) {
  const rows = await prisma.refund.findMany({
    where: { status: 'PROCESSING', gatewayRefundId: { not: null } },
    take: limit,
  });
  let recovered = 0;
  for (const row of rows) {
    const provider = await gateway.fetchRefund(row.gatewayRefundId);
    const status = String(provider.status || '').toLowerCase();
    if (status === 'processed' || status === 'failed') {
      const applied = await applyRefundWebhook(
        { id: row.gatewayRefundId, failure_reason: provider.failure_reason },
        status === 'processed' ? 'refund.processed' : 'refund.failed',
        `reconcile:${row.id}`,
      );
      if (applied) recovered += 1;
    }
  }
  return { checked: rows.length, recovered };
}

async function listPendingRefunds(requester) {
  const where = { status: 'PENDING' };
  where.order = { event: { organizerId: requester.id } };
  return prisma.refund.findMany({
    where,
    include: {
      order: { include: { event: { select: { title: true, organizerId: true } } } },
      requestedBy: { select: { name: true, email: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
}

function moneyNumber(value) {
  const amount = Number(value || 0);
  return Number.isFinite(amount) ? amount : 0;
}

function roundMoney(value) {
  return moneyNumber(value).toFixed(2);
}

async function analytics(filter = {}) {
  const where = filter.organizerId ? { event: { organizerId: filter.organizerId } } : {};
  const refundWhere = { status: 'PROCESSED' };
  if (filter.organizerId) refundWhere.order = { event: { organizerId: filter.organizerId } };
  const paymentWhere = filter.organizerId ? { order: { event: { organizerId: filter.organizerId } } } : {};

  const [grouped, refunds, paymentGroups, totalOrders, capturedPayments, pendingRefunds] = await Promise.all([
    prisma.order.groupBy({ by: ['status'], where, _sum: { total: true }, _count: { _all: true } }),
    prisma.refund.aggregate({ where: refundWhere, _sum: { amount: true }, _count: { _all: true } }),
    prisma.payment.groupBy({ by: ['status'], where: paymentWhere, _count: { _all: true } }),
    prisma.order.aggregate({ where, _sum: { total: true }, _count: { _all: true } }),
    prisma.payment.aggregate({
      where: { ...paymentWhere, status: { in: ['CAPTURED', 'PARTIALLY_REFUNDED', 'REFUNDED'] } },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.refund.aggregate({
      where: { ...refundWhere, status: undefined },
      _count: { _all: true },
    }).catch(() => ({ _count: { _all: 0 } })),
  ]);

  const byStatus = Object.fromEntries(grouped.map((row) => [row.status, { count: row._count._all, total: moneyNumber(row._sum.total) }]));
  const paymentsByStatus = Object.fromEntries(paymentGroups.map((row) => [row.status, row._count._all]));
  const free = await prisma.order.count({ where: { ...where, total: 0, status: 'PAID' } });
  const collection = moneyNumber(byStatus.PAID?.total);
  const capturedCollection = moneyNumber(capturedPayments._sum.amount);
  const grossRevenue = capturedCollection > 0 ? capturedCollection : collection;
  const refundAmount = moneyNumber(refunds._sum.amount);
  const pendingRefundCount = await prisma.refund.count({
    where: filter.organizerId
      ? { status: { in: ['PENDING', 'PROCESSING'] }, order: { event: { organizerId: filter.organizerId } } }
      : { status: { in: ['PENDING', 'PROCESSING'] } },
  });

  return {
    totalOrders: totalOrders._count._all,
    totalRegistrations: totalOrders._count._all,
    paidRegistrations: byStatus.PAID?.count || 0,
    paidOrders: byStatus.PAID?.count || 0,
    freeRegistrations: free,
    pendingPayments: (byStatus.CREATED?.count || 0) + (byStatus.PENDING?.count || 0),
    failedPayments: (byStatus.FAILED?.count || 0),
    failedTransactions: paymentsByStatus.FAILED || 0,
    cancelledOrders: byStatus.CANCELLED?.count || 0,
    expiredOrders: byStatus.EXPIRED?.count || 0,
    successfulTransactions: (paymentsByStatus.CAPTURED || 0) + (paymentsByStatus.PARTIALLY_REFUNDED || 0) + (paymentsByStatus.REFUNDED || 0),
    pendingRefunds: pendingRefundCount,
    processedRefunds: refunds._count?._all || 0,
    totalCollection: roundMoney(grossRevenue),
    grossRevenue: roundMoney(grossRevenue),
    refundAmount: roundMoney(refundAmount),
    totalRefundedAmount: roundMoney(refundAmount),
    netRevenue: roundMoney(Math.max(grossRevenue - refundAmount, 0)),
    paymentStatuses: paymentsByStatus,
  };
}

module.exports = {
  verify,
  recordFailure,
  cancelOrder,
  expireOrder,
  expireOrders,
  processWebhook,
  requestRefund,
  processRefund,
  rejectRefund,
  reconcileRefunds,
  listPendingRefunds,
  analytics,
};
