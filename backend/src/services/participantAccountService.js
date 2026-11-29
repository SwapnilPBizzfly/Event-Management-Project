'use strict';

const bcrypt = require('bcryptjs');
const platformService = require('./platformService');
const sessionService = require('./sessionService');
const twoFactorService = require('./twoFactorService');
const notificationService = require('./notificationService');
const { prisma } = require('../config/prisma');
const { httpError } = require('../utils/httpError');
const { notifySafely } = require('../utils/notify');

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

function assertParticipant(user) {
  if (user?.role !== 'PARTICIPANT') throw httpError(403, 'This area is available to participants only.');
}

function bearerToken(req) {
  // Prefer the token already verified by authMiddleware. The header is only a
  // fallback for direct service calls in tests.
  return req?.auth?.token || String(req?.headers?.authorization || '').split(' ')[1] || '';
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
  for (const [category, channel] of Object.entries(body || {})) {
    const fields = CHANNEL_FIELDS[category];
    if (!fields || !channel || typeof channel !== 'object') continue;
    for (const [key, field] of [['email', fields[0]], ['inApp', fields[1]]]) {
      if (channel[key] === undefined) continue;
      if (MANDATORY_CHANNELS.has(category) && channel[key] === false) {
        throw httpError(400, `${category} notifications are mandatory and cannot be disabled.`);
      }
      patch[field] = Boolean(channel[key]);
    }
  }
  if (!Object.keys(patch).length) throw httpError(400, 'Choose at least one notification preference.');
  return patch;
}

async function verifyPassword(user, password) {
  const stored = await prisma.user.findUnique({ where: { id: user.id }, select: { password: true } });
  if (!stored || !(await bcrypt.compare(String(password || ''), stored.password))) {
    throw httpError(400, 'Your current password is incorrect.');
  }
}

async function getProfile(user) {
  assertParticipant(user);
  return platformService.getProfile(user);
}

async function updateProfile(user, body) {
  assertParticipant(user);
  return platformService.updateProfile(user, body);
}

async function changePassword(user, body) {
  assertParticipant(user);
  await platformService.changePassword(user, body);
  return { message: 'Password updated. Please sign in again on other devices.' };
}

async function getSessions(user, req) {
  assertParticipant(user);
  return { sessions: await sessionService.list(user.id, bearerToken(req)) };
}

async function logout(user, req) {
  assertParticipant(user);
  const result = await sessionService.revokeCurrent(user.id, bearerToken(req));
  return { ...result, message: 'Signed out of this session.' };
}

async function revokeSession(user, req, id) {
  assertParticipant(user);
  const result = await sessionService.revoke(user.id, id, bearerToken(req));
  return { ...result, message: result.revoked ? 'Session revoked.' : 'Session was already revoked.' };
}

async function revokeOtherSessions(user, req) {
  assertParticipant(user);
  const result = await sessionService.revokeOthers(user.id, bearerToken(req));
  const count = result.revokedCount;
  return { ...result, message: count ? `${count} other session${count === 1 ? '' : 's'} signed out.` : 'No other active sessions.' };
}

async function getNotificationPreferences(user) {
  assertParticipant(user);
  return { categories: notificationView(await platformService.getPreferences(user)) };
}

async function updateNotificationPreferences(user, body) {
  assertParticipant(user);
  const patch = buildNotificationPatch(body);
  const updated = await platformService.updatePreferences(user, patch);
  return { categories: notificationView(updated) };
}

async function getPreferences(user) {
  assertParticipant(user);
  return platformService.getPreferences(user);
}

async function updatePreferences(user, body) {
  assertParticipant(user);
  return platformService.updatePreferences(user, body);
}

async function exportData(user, body) {
  assertParticipant(user);
  await verifyPassword(user, body.password);
  await prisma.privacyRequest.create({
    data: { userId: user.id, type: 'DATA_EXPORT', status: 'COMPLETED', metadata: { channel: 'account-settings' } },
  });
  const [exported, sessions, privacyRequests, passwordHistoryCount, twoFactor] = await Promise.all([
    platformService.exportAccountData(user),
    sessionService.list(user.id, ''),
    prisma.privacyRequest.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      select: { id: true, type: true, status: true, reason: true, createdAt: true, reviewedAt: true, reviewNote: true },
    }),
    prisma.passwordHistory.count({ where: { userId: user.id } }),
    twoFactorService.status(user.id),
  ]);
  // Session rows are already sanitised by sessionService; no token hashes or
  // raw JWTs are included in an export.
  return {
    ...exported,
    security: { twoFactor, sessions, passwordHistoryCount },
    privacyRequests,
  };
}

async function createPrivacyRequest(user, type, body) {
  assertParticipant(user);
  await verifyPassword(user, body.password);
  const status = type === 'DEACTIVATION' ? 'COMPLETED' : 'PENDING';
  const record = await prisma.privacyRequest.create({
    data: {
      userId: user.id,
      type,
      status,
      reason: body.reason ? String(body.reason).trim().slice(0, 500) : null,
      metadata: { channel: 'account-settings' },
    },
  });
  if (type === 'DEACTIVATION') {
    await prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: user.id }, data: { isActive: false } });
      await tx.userPreference.upsert({
        where: { userId: user.id },
        create: { userId: user.id, accountClosureRequested: true, closureReason: body.reason || null },
        update: { accountClosureRequested: true, closureReason: body.reason || null },
      });
      await tx.userSession.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });
  }
  return {
    id: record.id,
    type: record.type,
    status: record.status,
    createdAt: record.createdAt,
    message: type === 'DEACTIVATION'
      ? 'Your account has been deactivated. Contact support to reactivate it.'
      : 'Deletion request received. Financial records are retained as required by law.',
  };
}

async function listPrivacyRequests(user) {
  assertParticipant(user);
  const rows = await prisma.privacyRequest.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: 'desc' },
    select: { id: true, type: true, status: true, reason: true, createdAt: true, reviewedAt: true, reviewNote: true },
  });
  return { requests: rows };
}

async function getTwoFactor(user) {
  assertParticipant(user);
  return twoFactorService.status(user.id);
}

async function setupTwoFactor(user, body) {
  assertParticipant(user);
  return twoFactorService.beginSetup(user.id, body.password);
}

async function verifyTwoFactor(user, code) {
  assertParticipant(user);
  const result = await twoFactorService.completeSetup(user.id, code);
  await notifySafely(notificationService.createNotification({
    userId: user.id,
    type: 'LOGIN_ALERT',
    title: 'Two-factor authentication enabled',
    message: 'Your account is now protected by an authenticator app.',
  }));
  return result;
}

async function disableTwoFactor(user, body) {
  assertParticipant(user);
  return twoFactorService.disable(user.id, body.password, body.code);
}

async function regenerateRecoveryCodes(user, body) {
  assertParticipant(user);
  return twoFactorService.regenerateRecoveryCodes(user.id, body.password, body.code);
}

async function recoverTwoFactor(user, body) {
  assertParticipant(user);
  // Recovery codes are accepted by twoFactorService.disable in the same field
  // as an authenticator code; this route documents the recovery workflow.
  const result = await twoFactorService.disable(user.id, body.password, body.code);
  return { ...result, message: 'Recovery code accepted. Two-factor authentication has been disabled.' };
}

module.exports = {
  getProfile,
  updateProfile,
  changePassword,
  getSessions,
  logout,
  revokeSession,
  revokeOtherSessions,
  getNotificationPreferences,
  updateNotificationPreferences,
  getPreferences,
  updatePreferences,
  exportData,
  createPrivacyRequest,
  listPrivacyRequests,
  getTwoFactor,
  setupTwoFactor,
  verifyTwoFactor,
  disableTwoFactor,
  regenerateRecoveryCodes,
  recoverTwoFactor,
  notificationView,
};
