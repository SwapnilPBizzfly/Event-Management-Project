'use strict';

const notificationRepository = require('../repositories/notificationRepository');
const preferenceRepository = require('../repositories/preferenceRepository');
const { prisma } = require('../config/prisma');
const { httpError } = require('../utils/httpError');

const CATEGORY_KEYS = ['EVENT_UPDATES', 'REGISTRATIONS', 'CANCELLATIONS', 'REMINDERS', 'SUBSCRIPTIONS', 'PAYMENTS', 'SYSTEM'];
const CATEGORY_TYPES = {
  EVENT_UPDATES: ['NEW_EVENT', 'EVENT_UPDATED', 'ATTENDANCE_UPDATE'],
  REGISTRATIONS: ['REGISTRATION'],
  CANCELLATIONS: ['EVENT_CANCELLED', 'REGISTRATION_CANCELLED'],
  REMINDERS: ['EVENT_REMINDER'],
  SUBSCRIPTIONS: ['SUBSCRIPTION', 'SUBSCRIPTION_CANCELLED'],
  PAYMENTS: ['PAYMENT_SUCCESS', 'PAYMENT_FAILED', 'PAYMENT_PENDING', 'REFUND_INITIATED', 'REFUND_COMPLETED', 'REFUND_REJECTED'],
  SYSTEM: ['SYSTEM'],
};
// Granular category/channel gates. A notice is suppressed only when every
// field mapped to its type is explicitly disabled, so mandatory transactional
// and security channels remain on while optional categories can be tuned.
const PREFERENCE_FIELDS = {
  EVENT_UPDATES: ['eventsInApp', 'eventUpdates', 'notifyEvents'],
  REGISTRATIONS: ['accountInApp', 'registrationConfirmation', 'notifyRegistrations'],
  CANCELLATIONS: ['ticketsInApp', 'eventCancellation', 'notifyRegistrations'],
  REMINDERS: ['remindersInApp', 'eventReminders', 'upcomingEventReminders', 'notifyReminders'],
  SUBSCRIPTIONS: ['accountInApp', 'notifySystem'],
  PAYMENTS: ['paymentsInApp', 'paymentSuccessful', 'paymentFailed', 'refundUpdates', 'paymentNotifications'],
  SYSTEM: ['securityInApp', 'notifySystem'],
};
const TYPE_OVERRIDES = {
  PAYMENT_SUCCESS: ['paymentsInApp', 'paymentSuccessful', 'paymentNotifications'],
  PAYMENT_FAILED: ['paymentsInApp', 'paymentFailed', 'paymentNotifications'],
  PAYMENT_PENDING: ['paymentsInApp', 'paymentNotifications'],
  REFUND_INITIATED: ['paymentsInApp', 'refundUpdates', 'paymentNotifications'],
  REFUND_COMPLETED: ['paymentsInApp', 'refundUpdates', 'paymentNotifications'],
  REFUND_REJECTED: ['paymentsInApp', 'refundUpdates', 'paymentNotifications'],
  LOGIN_ALERT: ['securityInApp', 'loginAlerts'],
};

function categoryOf(type) {
  return CATEGORY_KEYS.find((category) => CATEGORY_TYPES[category].includes(type)) || 'SYSTEM';
}

function participantName(row) {
  const registration = row.registration;
  if (registration?.participant?.name) return registration.participant.name;
  const snapshot = [registration?.firstName, registration?.lastName].filter(Boolean).join(' ');
  return snapshot || registration?.participant?.email || registration?.emailSnapshot || '';
}

function decorate(row) {
  const name = participantName(row);
  const relatedLabel = row.event?.title
    || (row.order?.orderNumber ? `Order ${row.order.orderNumber}` : '')
    || (name ? `${name} · Registration` : '');
  const relatedMissing = Boolean(
    (row.eventId && !row.event)
    || (row.registrationId && !row.registration)
    || (row.orderId && !row.order),
  );
  return {
    ...row,
    category: categoryOf(row.type),
    isRead: Boolean(row.readAt),
    participantName: name,
    relatedLabel,
    relatedMissing,
  };
}

function preferenceFieldsFor(type) {
  return TYPE_OVERRIDES[type] || PREFERENCE_FIELDS[categoryOf(type)] || [];
}

async function recipientsAllow(rows, tx) {
  const userIds = [...new Set(rows.map((row) => row.userId))];
  if (!userIds.length) return [];
  const preferences = await preferenceRepository.findManyByUsers(userIds, tx);
  const byUser = new Map(preferences.map((item) => [item.userId, item]));
  return rows.filter((row) => {
    const preference = byUser.get(row.userId);
    if (!preference) return true;
    const fields = preferenceFieldsFor(row.type);
    return !fields.length || fields.some((field) => preference[field] !== false);
  });
}

// Repeated notices for the same event/registration in a short window are
// treated as retries. The event or registration ID is part of the key, so a
// genuine retry for a different purchase is still delivered.
async function excludeRecentDuplicates(rows, tx) {
  const candidates = rows.filter((row) => row.eventId || row.registrationId);
  if (!candidates.length) return rows;
  const since = new Date(Date.now() - 5 * 60 * 1000);
  const keyOf = (row) => `${row.userId}|${row.eventId || ''}|${row.registrationId || ''}|${row.orderId || ''}|${row.type}|${row.title}|${row.message}`;
  const existing = await notificationRepository.findRecentDuplicates(
    tx,
    {
      createdAt: { gte: since },
      OR: candidates.map((row) => ({
        userId: row.userId,
        eventId: row.eventId || null,
        registrationId: row.registrationId || null,
        orderId: row.orderId || null,
        type: row.type,
        title: row.title,
        message: row.message,
      })),
    },
    { userId: true, eventId: true, registrationId: true, orderId: true, type: true, title: true, message: true },
  );
  const seen = new Set(existing.map(keyOf));
  const freshKeys = new Set(candidates.filter((row) => !seen.has(keyOf(row))));
  return rows.filter((row) => (!row.eventId && !row.registrationId && !row.orderId) || freshKeys.has(row));
}

async function createNotification(input, tx = prisma) {
  const [allowed] = await recipientsAllow([input], tx);
  if (!allowed) return null;
  const [fresh] = await excludeRecentDuplicates([allowed], tx);
  if (!fresh) return null;
  try {
    return await notificationRepository.create(tx, fresh);
  } catch (error) {
    // A concurrent request can win a uniqueness race. Delivery is idempotent:
    // treat that as a duplicate rather than failing the caller's business write.
    if (error?.code === 'P2002') return null;
    throw error;
  }
}

async function createNotifications(inputs, tx = prisma) {
  if (!inputs.length) return 0;
  const allowed = await recipientsAllow(inputs, tx);
  const fresh = await excludeRecentDuplicates(allowed, tx);
  if (!fresh.length) return 0;
  const result = await notificationRepository.createMany(tx, fresh);
  return result.count;
}

function parsePagination(query) {
  const page = Number(query.page || 1);
  const limit = Number(query.limit || 10);
  if (!Number.isInteger(page) || page < 1) throw httpError(400, 'Page must be a positive integer.');
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) throw httpError(400, 'Limit must be between 1 and 50.');
  return { page, limit };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function dateBound(value, label, endOfDay = false) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) throw httpError(400, `Invalid ${label}.`);
  // A date-only "to" value means the whole calendar day, not midnight.
  if (endOfDay && /^\d{4}-\d{2}-\d{2}$/.test(String(value))) {
    parsed.setUTCHours(23, 59, 59, 999);
  }
  return parsed;
}

function buildWhere(userId, query) {
  const where = { userId };
  const conditions = [];
  const search = String(query.q || '').trim();
  if (search.length > 100) throw httpError(400, 'Search text must be 100 characters or fewer.');
  if (search) {
    const contains = { contains: search, mode: 'insensitive' };
    where.OR = [
      { title: contains },
      { message: contains },
      { event: { title: contains } },
      { event: { venueName: contains } },
      { order: { orderNumber: contains } },
      { registration: { firstName: contains } },
      { registration: { lastName: contains } },
      { registration: { emailSnapshot: contains } },
      { registration: { participant: { name: contains } } },
      { registration: { participant: { email: contains } } },
    ];
  }
  const category = String(query.category || 'ALL').toUpperCase();
  if (category !== 'ALL') {
    if (!CATEGORY_KEYS.includes(category)) throw httpError(400, 'Unknown notification category.');
    conditions.push({ type: { in: CATEGORY_TYPES[category] } });
  }
  const type = String(query.type || '').trim().toUpperCase();
  if (type) conditions.push({ type });
  const status = String(query.status || 'ALL').toUpperCase();
  if (!['ALL', 'READ', 'UNREAD'].includes(status)) throw httpError(400, 'Status must be all, read or unread.');
  if (status === 'READ') where.readAt = { not: null };
  if (status === 'UNREAD') where.readAt = null;
  const notificationId = String(query.notificationId || '').trim();
  if (notificationId) {
    if (!UUID.test(notificationId)) throw httpError(400, 'Invalid notification id.');
    where.id = notificationId;
  }
  if (query.from || query.to) {
    const from = query.from ? dateBound(query.from, 'start date') : null;
    const to = query.to ? dateBound(query.to, 'end date', true) : null;
    if (from && to && from > to) throw httpError(400, 'End date must be on or after start date.');
    where.createdAt = { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) };
  }
  if (conditions.length) where.AND = conditions;
  return where;
}

async function list(userId, query = {}) {
  const { page, limit } = parsePagination(query);
  const where = buildWhere(userId, query);
  const orderBy = { createdAt: String(query.sort || 'newest').toLowerCase() === 'oldest' ? 'asc' : 'desc' };
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const [rows, total, unread, today, totalAll] = await Promise.all([
    notificationRepository.list(userId, where, orderBy, (page - 1) * limit, limit),
    notificationRepository.count(where),
    notificationRepository.count({ userId, readAt: null }),
    notificationRepository.count({ userId, createdAt: { gte: startOfToday } }),
    notificationRepository.count({ userId }),
  ]);
  return {
    notifications: rows.map(decorate),
    pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
    stats: { total: totalAll, unread, read: totalAll - unread, today },
  };
}

async function unreadCount(userId) {
  return notificationRepository.count({ userId, readAt: null });
}

async function markRead(userId, id) {
  const result = await notificationRepository.updateMany({ id, userId }, { readAt: new Date() });
  if (!result.count) throw httpError(404, 'Notification not found.');
  return result.count;
}

async function markUnread(userId, id) {
  const result = await notificationRepository.updateMany({ id, userId }, { readAt: null });
  if (!result.count) throw httpError(404, 'Notification not found.');
  return result.count;
}

async function markAllRead(userId) {
  const result = await notificationRepository.updateMany({ userId, readAt: null }, { readAt: new Date() });
  return result.count;
}

async function remove(userId, id) {
  const result = await notificationRepository.deleteMany({ id, userId });
  if (!result.count) throw httpError(404, 'Notification not found.');
  return result.count;
}

function parseIds(input) {
  if (!Array.isArray(input) || !input.length || input.length > 100) throw httpError(400, 'Select between 1 and 100 notifications.');
  if (!input.every((id) => typeof id === 'string' && UUID.test(id))) throw httpError(400, 'Invalid notification id.');
  return [...new Set(input)];
}

function bulkResult(ids, affected) {
  return { requested: ids.length, affected, skipped: ids.length - affected };
}

async function bulkRead(userId, input) {
  const ids = parseIds(input);
  // One transaction keeps the ownership check and the write consistent if a
  // concurrent request deletes or reassigns a selected notification.
  return prisma.$transaction(async (tx) => {
    const owned = await notificationRepository.count({ id: { in: ids }, userId }, tx);
    const result = await notificationRepository.updateMany({ id: { in: ids }, userId }, { readAt: new Date() }, tx);
    return bulkResult(ids, Math.min(result.count, owned));
  });
}

async function bulkDelete(userId, input) {
  const ids = parseIds(input);
  return prisma.$transaction(async (tx) => {
    const owned = await notificationRepository.count({ id: { in: ids }, userId }, tx);
    const result = await notificationRepository.deleteMany({ id: { in: ids }, userId }, tx);
    return bulkResult(ids, Math.min(result.count, owned));
  });
}

module.exports = {
  CATEGORY_KEYS,
  categoryOf,
  createNotification,
  createNotifications,
  list,
  unreadCount,
  markRead,
  markUnread,
  markAllRead,
  remove,
  bulkRead,
  bulkDelete,
};
