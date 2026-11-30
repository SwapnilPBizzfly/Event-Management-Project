'use strict';

const { prisma } = require('../config/prisma');
const { config } = require('../config/env');
const { redactSecrets } = require('../utils/log');

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// One canonical status per business action. History must never show an event's
// scheduling status in place of the status of the recorded activity.
const STATUS_BY_ACTION = Object.freeze({
  EVENT_CREATED: 'CREATED',
  EVENT_UPDATED: 'UPDATED',
  EVENT_PUBLISHED: 'PUBLISHED',
  EVENT_CANCELLED: 'CANCELLED',
  EVENT_DELETED: 'DELETED',
  TICKET_CATEGORY_CREATED: 'CREATED',
  TICKET_CATEGORY_UPDATED: 'UPDATED',
  TICKET_CATEGORY_DELETED: 'DELETED',
  TICKET_CATEGORY_STATUS_UPDATED: 'UPDATED',
  TICKET_QUANTITY_UPDATED: 'UPDATED',
  TICKET_PRICE_UPDATED: 'UPDATED',
  REGISTRATION_CREATED: 'CONFIRMED',
  REGISTRATION_CONFIRMED: 'CONFIRMED',
  REGISTRATION_UPDATED: 'UPDATED',
  REGISTRATION_REACTIVATED: 'CONFIRMED',
  REGISTRATION_CANCELLED: 'CANCELLED',
  ORDER_CREATED: 'CREATED',
  PAYMENT_INITIATED: 'PENDING',
  PAYMENT_SUCCESSFUL: 'SUCCESSFUL',
  PAYMENT_FAILED: 'FAILED',
  PAYMENT_COLLECTED: 'SUCCESSFUL',
  PAYMENT_SIGNATURE_INVALID: 'FAILED',
  PAYMENT_ORDER_FAILED: 'FAILED',
  ORDER_CANCELLED: 'CANCELLED',
  ORDER_EXPIRED: 'EXPIRED',
  REFUND_REQUESTED: 'PENDING',
  REFUND_PROCESSED: 'SUCCESSFUL',
  REFUND_FAILED: 'FAILED',
  REFUND_REJECTED: 'CANCELLED',
  PARTICIPANT_SUBSCRIBED: 'CREATED',
  PARTICIPANT_UNSUBSCRIBED: 'CANCELLED',
});

const TYPE_ALIASES = Object.freeze({
  EVENT_EDITED: 'EVENT_UPDATED',
  PAYMENT_VERIFIED: 'PAYMENT_SUCCESSFUL',
  FREE_REGISTRATION_CONFIRMED: 'REGISTRATION_CONFIRMED',
});

const TEST_DESCRIPTION_MARKERS = [
  /Live Probe registered for Probe (?:free|venue) \d{10,}-[0-9a-f]{3,}/i,
  /(?:Probe free|Probe venue|Alias ticket|Ticket management|Free workflow event|Venue workflow event) \d{10,}-[0-9a-f]{3,}/i,
  /DEMO: Eventora Registration Walkthrough/i,
  /TEST EVENT (?:0[1-9]|10) - (?:Product Design Meetup|Community Coffee Morning|React Workshop|Startup Pitch Night|Urban Photography Walk|Community Garden Day|Accessible Product Design|Local Makers Market|Winter Music Social|Volunteer Appreciation)/i,
];

function isTestRun() {
  return config.nodeEnv === 'test' || config.nodeEnv === 'testing' || process.env.VITEST === 'true';
}

function normalizeToken(value) {
  return String(value ?? '').trim().toUpperCase().replace(/[\s-]+/g, '_');
}

function asUuid(value) {
  const text = String(value ?? '').trim();
  return UUID_PATTERN.test(text) ? text : null;
}

function attendanceFromDescription(description) {
  const text = String(description || '');
  if (/as\s+NOT[_ ]ATTENDED/i.test(text)) return 'NOT ATTENDED';
  if (/as\s+ATTENDED/i.test(text)) return 'ATTENDED';
  return '';
}

function resolveActivityType(input) {
  const requested = normalizeToken(input.activityType || input.action);
  const action = normalizeToken(input.action);
  if (requested === 'ATTENDANCE_UPDATED' || action === 'ATTENDANCE_UPDATED') {
    const attendance = attendanceFromDescription(input.description);
    if (attendance === 'NOT ATTENDED') return 'ATTENDANCE_NOT_MARKED';
    if (attendance === 'ATTENDED') return 'ATTENDANCE_MARKED';
  }
  return TYPE_ALIASES[requested] || requested || 'SYSTEM_ACTIVITY';
}

function resolveStatus(input, activityType) {
  if (input.status != null && String(input.status).trim()) {
    return String(input.status).trim().toUpperCase();
  }
  if (activityType === 'ATTENDANCE_NOT_MARKED') return 'NOT ATTENDED';
  if (activityType === 'ATTENDANCE_MARKED') return 'ATTENDED';
  return STATUS_BY_ACTION[activityType] || STATUS_BY_ACTION[normalizeToken(input.action)] || 'UPDATED';
}

function isTestActivity(input) {
  if (typeof input.isTestData === 'boolean') return input.isTestData;
  if (input.metadata && (input.metadata.testData === true || input.metadata.testData === 'true')) return true;
  if (isTestRun()) return true;
  return TEST_DESCRIPTION_MARKERS.some((marker) => marker.test(String(input.description || '')));
}

function dedupeKeyFor(input, activityType) {
  const explicit = String(input.dedupeKey || '').trim();
  if (explicit) return explicit;
  const idempotency = String(input.idempotencyKey || input.metadata?.idempotencyKey || '').trim();
  if (!idempotency) return null;
  return `${activityType}:${idempotency}`;
}

async function resolveReferences(client, input) {
  const entityId = asUuid(input.entityId);
  let actorId = asUuid(input.actorId || input.adminId);
  let eventId = asUuid(input.eventId);
  let registrationId = asUuid(input.registrationId);
  let orderId = asUuid(input.orderId);
  let paymentId = asUuid(input.paymentId);

  const entityType = normalizeToken(input.entityType);
  if (!eventId && entityType === 'EVENT') eventId = entityId;
  if (!registrationId && entityType === 'REGISTRATION') registrationId = entityId;
  if (!orderId && entityType === 'ORDER') orderId = entityId;
  if (!paymentId && entityType === 'PAYMENT') paymentId = entityId;

  if (orderId && !eventId) {
    const order = await client.order.findUnique({ where: { id: orderId }, select: { eventId: true } });
    eventId = order?.eventId || null;
  }
  if (paymentId && !orderId) {
    const payment = await client.payment.findUnique({ where: { id: paymentId }, select: { orderId: true } });
    orderId = payment?.orderId || null;
    if (orderId && !eventId) {
      const order = await client.order.findUnique({ where: { id: orderId }, select: { eventId: true } });
      eventId = order?.eventId || null;
    }
  }
  if (registrationId && !eventId) {
    const registration = await client.registration.findUnique({ where: { id: registrationId }, select: { eventId: true } });
    eventId = registration?.eventId || null;
  }

  let actorRole = String(input.actorRole || '').trim().toUpperCase() || null;
  if (actorId && !actorRole) {
    const actor = await client.user.findUnique({ where: { id: actorId }, select: { role: true } });
    actorRole = actor?.role || null;
  }

  return { actorId, actorRole, eventId, registrationId, orderId, paymentId };
}

/**
 * The single write path for every activity record. It normalizes legacy action
 * names, attaches structured relationships, applies an activity-specific
 * status, stamps its own creation time in PostgreSQL, and is idempotent when a
 * caller supplies a dedupe/idempotency key.
 */
async function logActivity(input, client = prisma) {
  const db = client && typeof client.activityLog?.create === 'function' ? client : prisma;
  const activityType = resolveActivityType(input);
  const status = resolveStatus(input, activityType);
  const refs = await resolveReferences(db, input);
  const dedupeKey = dedupeKeyFor(input, activityType);

  if (dedupeKey) {
    const existing = await db.activityLog.findUnique({ where: { dedupeKey } });
    if (existing) return existing;
  }

  const data = {
    id: input.id || undefined,
    adminId: refs.actorId || asUuid(input.adminId) || null,
    actorId: refs.actorId,
    actorRole: refs.actorRole,
    eventId: refs.eventId,
    registrationId: refs.registrationId,
    orderId: refs.orderId,
    paymentId: refs.paymentId,
    action: normalizeToken(input.action || activityType),
    activityType,
    description: String(input.description || '').trim(),
    status,
    entityType: input.entityType || null,
    entityId: input.entityId || null,
    metadata: input.metadata || null,
    dedupeKey,
    isTestData: isTestActivity(input),
    // createdAt is deliberately omitted: PostgreSQL CURRENT_TIMESTAMP records
    // the instant this activity is written, never an event or order date.
  };

  try {
    return await db.activityLog.create({ data });
  } catch (error) {
    if (dedupeKey && error.code === 'P2002') {
      const existing = await db.activityLog.findUnique({ where: { dedupeKey } });
      if (existing) return existing;
    }
    console.error('[activityLogService] failed to record activity:', redactSecrets(error));
    throw error;
  }
}

module.exports = {
  logActivity,
  resolveActivityType,
  resolveStatus,
  isTestActivity,
  isTestRun,
  STATUS_BY_ACTION,
};
