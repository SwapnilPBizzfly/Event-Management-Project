'use strict';

const { prisma } = require('../config/prisma');
const { hashToken } = require('../utils/session');
const { httpError } = require('../utils/httpError');

const ACTIVE_TOUCH_WINDOW_MS = 60 * 1000;

function safeSession(row, currentHash) {
  return {
    id: row.id,
    deviceLabel: row.deviceLabel,
    browser: row.browser,
    os: row.os,
    ipAddress: row.ipAddress,
    lastActiveAt: row.lastActiveAt,
    createdAt: row.createdAt,
    expiresAt: row.expiresAt,
    isCurrent: row.tokenHash === currentHash,
  };
}

async function create({ userId, token, meta = {}, expiresAt }) {
  const row = await prisma.userSession.create({
    data: {
      userId,
      tokenHash: hashToken(token),
      userAgent: meta.userAgent || null,
      ipAddress: meta.ipAddress || null,
      deviceLabel: meta.deviceLabel || null,
      browser: meta.browser || null,
      os: meta.os || null,
      expiresAt,
    },
  });
  return safeSession(row, row.tokenHash);
}

// Legacy tokens have no session id and cannot be revoked individually. They
// remain valid until password change or expiry so older clients keep working;
// only newly issued tokens participate in Active Sessions management.
async function assertActive(token, payload) {
  if (!payload?.sid) return { legacy: true };
  const row = await prisma.userSession.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!row || row.userId !== payload.sub) throw httpError(401, 'This session is no longer valid. Please log in again.');
  if (row.revokedAt) throw httpError(401, 'This session was revoked. Please log in again.');
  if (row.expiresAt.getTime() <= Date.now()) throw httpError(401, 'This session has expired. Please log in again.');
  if (Date.now() - row.lastActiveAt.getTime() > ACTIVE_TOUCH_WINDOW_MS) {
    await prisma.userSession.update({ where: { id: row.id }, data: { lastActiveAt: new Date() } }).catch(() => {});
  }
  return { legacy: false, session: row };
}

async function list(userId, token) {
  const currentHash = hashToken(token);
  const rows = await prisma.userSession.findMany({
    where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { lastActiveAt: 'desc' },
  });
  return rows.map((row) => safeSession(row, currentHash));
}

async function revokeSession(userId, sessionId, token) {
  const row = await prisma.userSession.findFirst({ where: { id: sessionId, userId } });
  if (!row) return false;
  if (token && row.tokenHash === hashToken(token)) {
    throw httpError(400, 'You cannot revoke the session you are using.');
  }
  if (!row.revokedAt) {
    await prisma.userSession.update({ where: { id: row.id }, data: { revokedAt: new Date() } });
  }
  return true;
}

async function revoke(userId, sessionId, token) {
  const revoked = await revokeSession(userId, sessionId, token);
  if (!revoked) throw httpError(404, 'Session not found.');
  return { revoked: true };
}

async function revokeOthers(userId, token) {
  const result = await prisma.userSession.updateMany({
    where: { userId, tokenHash: { not: hashToken(token) }, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return { revokedCount: result.count };
}

async function revokeCurrent(userId, token) {
  const result = await prisma.userSession.updateMany({
    where: { userId, tokenHash: hashToken(token), revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return { revokedCount: result.count };
}

async function revokeAll(userId) {
  const result = await prisma.userSession.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return { revokedCount: result.count };
}

module.exports = {
  create,
  assertActive,
  list,
  revoke,
  revokeCurrent,
  revokeOthers,
  revokeAll,
  hashToken,
  // Compatibility with the shared account services used by both roles.
  tokenHash: hashToken,
  listSessions: list,
  revokeSession,
};
