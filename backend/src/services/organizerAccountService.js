'use strict';

const bcrypt = require('bcryptjs');
const { prisma } = require('../config/prisma');
const platformService = require('./platformService');
const sessionService = require('./sessionService');
const twoFactorService = require('./twoFactorService');
const preferenceRepository = require('../repositories/preferenceRepository');
const { httpError } = require('../utils/httpError');
const { isOrganizer } = require('../utils/roles');

const CHANNEL_FIELDS = {
  events: ['eventsEmail', 'eventsInApp'],
  tickets: ['ticketsEmail', 'ticketsInApp'],
  payments: ['paymentsEmail', 'paymentsInApp'],
  account: ['accountEmail', 'accountInApp'],
  reminders: ['remindersEmail', 'remindersInApp'],
  promotions: ['promotionsEmail', 'promotionsInApp'],
  transactional: ['transactionalEmail', 'transactionalInApp'],
  security: ['securityEmail', 'securityInApp'],
};
const MANDATORY_CHANNELS = new Set(['transactional', 'security']);

function assertOrganizer(user) {
  if (!isOrganizer(user?.role)) throw httpError(403, 'This area is available to organizers only.');
}

function notificationView(preferences) {
  return Object.fromEntries(Object.entries(CHANNEL_FIELDS).map(([category, [emailKey, inAppKey]]) => [
    category,
    {
      email: Boolean(preferences[emailKey]),
      inApp: Boolean(preferences[inAppKey]),
      mandatory: MANDATORY_CHANNELS.has(category),
    },
  ]));
}

function buildNotificationPatch(body) {
  const patch = {};
  for (const [category, channels] of Object.entries(body || {})) {
    const fields = CHANNEL_FIELDS[category];
    if (!fields || !channels || typeof channels !== 'object') continue;
    for (const [key, field] of [['email', fields[0]], ['inApp', fields[1]]]) {
      if (channels[key] === undefined) continue;
      if (MANDATORY_CHANNELS.has(category) && channels[key] === false) {
        throw httpError(400, `${category} notifications are mandatory and cannot be disabled.`);
      }
      patch[field] = Boolean(channels[key]);
    }
  }
  if (!Object.keys(patch).length) throw httpError(400, 'Choose at least one notification preference.');
  return patch;
}

function currentToken(req) {
  return req?.auth?.token || String(req?.headers?.authorization || '').split(' ')[1] || '';
}

async function verifyPassword(userId, password) {
  const stored = await prisma.user.findUnique({ where: { id: userId }, select: { password: true } });
  if (!stored || !(await bcrypt.compare(String(password || ''), stored.password))) {
    throw httpError(400, 'Your current password is incorrect.');
  }
}

async function securityOverview(user, req) {
  assertOrganizer(user);
  const [sessions, twoFactor] = await Promise.all([
    sessionService.list(user.id, currentToken(req)),
    twoFactorService.status(user.id),
  ]);
  return {
    sessions,
    twoFactor,
    activeSessionCount: sessions.length,
  };
}

function listSessions(user, req) {
  assertOrganizer(user);
  return sessionService.list(user.id, currentToken(req));
}

function revokeSession(user, req, sessionId) {
  assertOrganizer(user);
  return sessionService.revoke(user.id, sessionId, currentToken(req));
}

function revokeOtherSessions(user, req) {
  assertOrganizer(user);
  return sessionService.revokeOthers(user.id, currentToken(req));
}

function logout(user, req) {
  assertOrganizer(user);
  return sessionService.revokeCurrent(user.id, currentToken(req));
}

function twoFactorStatus(user) {
  assertOrganizer(user);
  return twoFactorService.status(user.id);
}

function setupTwoFactor(user, password) {
  assertOrganizer(user);
  return twoFactorService.beginSetup(user.id, password);
}

function verifyTwoFactor(user, code) {
  assertOrganizer(user);
  return twoFactorService.completeSetup(user.id, code);
}

function disableTwoFactor(user, password, code) {
  assertOrganizer(user);
  return twoFactorService.disable(user.id, password, code);
}

function regenerateRecoveryCodes(user, password, code) {
  assertOrganizer(user);
  return twoFactorService.regenerateRecoveryCodes(user.id, password, code);
}

function recoverTwoFactor(user, password, code) {
  assertOrganizer(user);
  return twoFactorService.disable(user.id, password, code);
}

async function getNotificationPreferences(user) {
  assertOrganizer(user);
  return notificationView(await platformService.getPreferences(user));
}

async function updateNotificationPreferences(user, body) {
  assertOrganizer(user);
  const patch = buildNotificationPatch(body);
  return notificationView(await platformService.updatePreferences(user, patch));
}

async function privacyOverview(user) {
  assertOrganizer(user);
  const [events, participants, orders, requests] = await Promise.all([
    prisma.event.count({ where: { organizerId: user.id } }),
    prisma.registration.count({ where: { event: { organizerId: user.id }, status: 'REGISTERED' } }),
    prisma.order.count({ where: { event: { organizerId: user.id } } }),
    prisma.privacyRequest.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      select: { id: true, type: true, status: true, reason: true, createdAt: true, reviewedAt: true, reviewNote: true },
    }),
  ]);
  return {
    data: {
      profile: 'Name, contact details, organization and preferences',
      events: `${events} event record${events === 1 ? '' : 's'}`,
      participants: `${participants} registration${participants === 1 ? '' : 's'}`,
      financial: `${orders} order record${orders === 1 ? '' : 's'} retained for accounting and dispute resolution`,
    },
    requests,
    retentionNotice: 'Deletion requests are recorded for review. Financial and audit records are retained where required by law.',
  };
}

async function requestExport(user, body) {
  assertOrganizer(user);
  await verifyPassword(user.id, body.password);
  await prisma.privacyRequest.create({
    data: {
      userId: user.id,
      type: 'DATA_EXPORT',
      status: 'COMPLETED',
      reason: body.reason || null,
      metadata: { channel: 'organizer-account-settings' },
    },
  });
  return platformService.exportAccountData(user);
}

async function createPrivacyRequest(user, type, body) {
  assertOrganizer(user);
  await verifyPassword(user.id, body.password);
  const request = await prisma.privacyRequest.create({
    data: {
      userId: user.id,
      type,
      status: 'PENDING',
      reason: body.reason || null,
      metadata: { channel: 'organizer-account-settings' },
    },
  });
  const patch = type === 'DEACTIVATION'
    ? { accountClosureRequested: true, closureReason: body.reason || null }
    : { accountClosureRequested: true, closureReason: body.reason || null };
  await preferenceRepository.upsert(user.id, patch);
  return {
    id: request.id,
    type: request.type,
    status: request.status,
    createdAt: request.createdAt,
    message: type === 'DEACTIVATION'
      ? 'Deactivation request received. Your account remains active until our team confirms the closure.'
      : 'Deletion request received. Financial records are retained as required by law.',
  };
}

module.exports = {
  securityOverview,
  listSessions,
  revokeSession,
  revokeOtherSessions,
  logout,
  twoFactorStatus,
  setupTwoFactor,
  verifyTwoFactor,
  disableTwoFactor,
  regenerateRecoveryCodes,
  recoverTwoFactor,
  getNotificationPreferences,
  updateNotificationPreferences,
  privacyOverview,
  requestExport,
  createPrivacyRequest,
};
