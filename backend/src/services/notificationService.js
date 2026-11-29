'use strict';

const notificationRepository = require('../repositories/notificationRepository');
const preferenceRepository = require('../repositories/preferenceRepository');
const { prisma } = require('../config/prisma');
const { httpError } = require('../utils/httpError');

const CATEGORY_KEYS = ['EVENT_UPDATES', 'REGISTRATIONS', 'CANCELLATIONS', 'REMINDERS', 'SUBSCRIPTIONS', 'SYSTEM'];
const CATEGORY_TYPES = {
  EVENT_UPDATES: ['NEW_EVENT', 'EVENT_UPDATED', 'ATTENDANCE_UPDATE'],
  REGISTRATIONS: ['REGISTRATION'],
  CANCELLATIONS: ['EVENT_CANCELLED', 'REGISTRATION_CANCELLED'],
  REMINDERS: ['EVENT_REMINDER'],
  SUBSCRIPTIONS: ['SUBSCRIPTION', 'SUBSCRIPTION_CANCELLED'],
  SYSTEM: ['SYSTEM'],
};
const PREFERENCE_FIELDS = {
  EVENT_UPDATES: 'notifyEvents',
  REGISTRATIONS: 'notifyRegistrations',
  CANCELLATIONS: 'notifyRegistrations',
  REMINDERS: 'notifyReminders',
  SUBSCRIPTIONS: 'notifySystem',
  SYSTEM: 'notifySystem',
};

function categoryOf(type) {
  return CATEGORY_KEYS.find((category) => CATEGORY_TYPES[category].includes(type)) || 'SYSTEM';
}

function decorate(row) {
  return { ...row, category: categoryOf(row.type), isRead: Boolean(row.readAt) };
}

function preferenceField(type) {
  return PREFERENCE_FIELDS[categoryOf(type)];
}

async function recipientsAllow(rows, tx) {
  const userIds = [...new Set(rows.map((row) => row.userId))];
  if (!userIds.length) return [];
  const preferences = await preferenceRepository.findManyByUsers(userIds, tx);
  const byUser = new Map(preferences.map((item) => [item.userId, item]));
  return rows.filter((row) => {
    const preference = byUser.get(row.userId);
    return !preference || preference[preferenceField(row.type)] !== false;
  });
}

// Repeated notices for the same event/registration in a short window are
// treated as retries. The event or registration ID is part of the key, so a
// genuine retry for a different purchase is still delivered.
async function excludeRecentDuplicates(rows, tx) {
  const candidates = rows.filter((row) => row.eventId || row.registrationId);
  if (!candidates.length) return rows;
  const since = new Date(Date.now() - 5 * 60 * 1000);
  const keyOf = (row) => `${row.userId}|${row.eventId || ''}|${row.registrationId || ''}|${row.type}|${row.title}|${row.message}`;
  const existing = await notificationRepository.findRecentDuplicates(
    tx,
    {
      createdAt: { gte: since },
      OR: candidates.map((row) => ({
        userId: row.userId,
        eventId: row.eventId || null,
        registrationId: row.registrationId || null,
        type: row.type,
        title: row.title,
        message: row.message,
      })),
    },
    { userId: true, eventId: true, registrationId: true, type: true, title: true, message: true },
  );
  const seen = new Set(existing.map(keyOf));
  const freshKeys = new Set(candidates.filter((row) => !seen.has(keyOf(row))));
  return rows.filter((row) => (!row.eventId && !row.registrationId) || freshKeys.has(row));
}

async function createNotification(input, tx = prisma) {
  const [allowed] = await recipientsAllow([input], tx);
  if (!allowed) return null;
  const [fresh] = await excludeRecentDuplicates([allowed], tx);
  if (!fresh) return null;
  return notificationRepository.create(tx, fresh);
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

function buildWhere(userId, query) {
  const where = { userId };
  const search = String(query.q || '').trim();
  if (search.length > 100) throw httpError(400, 'Search text must be 100 characters or fewer.');
  if (search) where.OR = [{ title: { contains: search, mode: 'insensitive' } }, { message: { contains: search, mode: 'insensitive' } }];
  const category = String(query.category || 'ALL').toUpperCase();
  if (category !== 'ALL') {
    if (!CATEGORY_KEYS.includes(category)) throw httpError(400, 'Unknown notification category.');
    where.type = { in: CATEGORY_TYPES[category] };
  }
  const type = String(query.type || '').trim();
  if (type) where.type = { ...(where.type || {}), equals: type };
  const status = String(query.status || 'ALL').toUpperCase();
  if (!['ALL', 'READ', 'UNREAD'].includes(status)) throw httpError(400, 'Status must be all, read or unread.');
  if (status === 'READ') where.readAt = { not: null };
  if (status === 'UNREAD') where.readAt = null;
  if (query.from || query.to) {
    where.createdAt = {};
    if (query.from) {
      const from = new Date(query.from);
      if (Number.isNaN(from.getTime())) throw httpError(400, 'Invalid start date.');
      where.createdAt.gte = from;
    }
    if (query.to) {
      const to = new Date(query.to);
      if (Number.isNaN(to.getTime())) throw httpError(400, 'Invalid end date.');
      where.createdAt.lte = to;
    }
  }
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
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!input.every((id) => typeof id === 'string' && uuid.test(id))) throw httpError(400, 'Invalid notification id.');
  return input;
}

async function bulkRead(userId, input) {
  const ids = parseIds(input);
  const result = await notificationRepository.updateMany({ id: { in: ids }, userId }, { readAt: new Date() });
  return result.count;
}

async function bulkDelete(userId, input) {
  const ids = parseIds(input);
  const result = await notificationRepository.deleteMany({ id: { in: ids }, userId });
  return result.count;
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
