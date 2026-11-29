'use strict';

const notificationService = require('../services/notificationService');
const { bulkIdsSchema, notificationListQuerySchema } = require('../validators');

async function list(req, res, next) {
  try {
    const query = notificationListQuerySchema.parse(req.query);
    res.json({ success: true, data: await notificationService.list(req.user.id, query) });
  } catch (error) {
    next(error);
  }
}

async function unread(req, res, next) {
  try {
    res.json({ success: true, data: { count: await notificationService.unreadCount(req.user.id) } });
  } catch (error) {
    next(error);
  }
}

async function markRead(req, res, next) {
  try {
    await notificationService.markRead(req.user.id, req.params.id);
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
}

async function markUnread(req, res, next) {
  try {
    await notificationService.markUnread(req.user.id, req.params.id);
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
}

async function markAllRead(req, res, next) {
  try {
    const count = await notificationService.markAllRead(req.user.id);
    res.json({ success: true, data: { updated: count } });
  } catch (error) {
    next(error);
  }
}

async function remove(req, res, next) {
  try {
    await notificationService.remove(req.user.id, req.params.id);
    res.json({ success: true, message: 'Notification deleted' });
  } catch (error) {
    next(error);
  }
}

async function bulkRead(req, res, next) {
  try {
    const result = await notificationService.bulkRead(req.user.id, bulkIdsSchema.parse(req.body || {}).ids);
    res.json({ success: true, data: { updated: result.affected, requested: result.requested, skipped: result.skipped } });
  } catch (error) {
    next(error);
  }
}

async function bulkDelete(req, res, next) {
  try {
    const result = await notificationService.bulkDelete(req.user.id, bulkIdsSchema.parse(req.body || {}).ids);
    res.json({ success: true, data: { deleted: result.affected, requested: result.requested, skipped: result.skipped } });
  } catch (error) {
    next(error);
  }
}

module.exports = { list, unread, markRead, markUnread, markAllRead, remove, bulkRead, bulkDelete };
