'use strict';

const bcrypt = require('bcryptjs');
const QRCode = require('qrcode');
const userRepository = require('../repositories/userRepository');
const { prisma } = require('../config/prisma');
const { httpError } = require('../utils/httpError');
const {
  generateSecret,
  verifyCode,
  otpauthUrl,
  encryptSecret,
  decryptSecret,
  hashCode,
  generateRecoveryCodes,
} = require('../utils/totp');

const SETUP_WINDOW_MS = 10 * 60 * 1000;
const RECOVERY_CODE_COUNT = 8;

async function assertPassword(userId, password) {
  const user = await userRepository.findById(userId);
  if (!user || !(await bcrypt.compare(String(password || ''), user.password))) {
    throw httpError(400, 'Your password is incorrect.');
  }
  return user;
}

async function status(userId) {
  const user = await userRepository.findById(userId);
  if (!user) throw httpError(404, 'Account not found.');
  const recoveryCodesRemaining = await prisma.twoFactorRecoveryCode.count({
    where: { userId, usedAt: null },
  });
  return {
    enabled: Boolean(user.twoFactorEnabledAt),
    enabledAt: user.twoFactorEnabledAt,
    setupPending: Boolean(user.twoFactorPendingSecret && user.twoFactorPendingExpiresAt?.getTime() > Date.now()),
    recoveryCodesRemaining,
  };
}

async function beginSetup(userId, password) {
  const user = await assertPassword(userId, password);
  if (user.twoFactorEnabledAt) throw httpError(409, 'Two-factor authentication is already enabled.');
  const secret = generateSecret();
  await userRepository.update(userId, {
    twoFactorPendingSecret: encryptSecret(secret),
    twoFactorPendingExpiresAt: new Date(Date.now() + SETUP_WINDOW_MS),
  });
  const uri = otpauthUrl({ secret, email: user.email });
  const qrDataUrl = await QRCode.toDataURL(uri, { margin: 1, width: 220, color: { dark: '#141414', light: '#ffffff' } });
  return { secret, otpauthUrl: uri, qrDataUrl, expiresAt: new Date(Date.now() + SETUP_WINDOW_MS) };
}

async function completeSetup(userId, code) {
  const user = await userRepository.findById(userId);
  if (!user?.twoFactorPendingSecret || !user.twoFactorPendingExpiresAt || user.twoFactorPendingExpiresAt.getTime() <= Date.now()) {
    throw httpError(400, 'Start two-factor setup again; this setup window expired.');
  }
  const secret = decryptSecret(user.twoFactorPendingSecret);
  if (!verifyCode(secret, code)) throw httpError(400, 'That authenticator code is invalid or expired.');

  const recoveryCodes = generateRecoveryCodes(RECOVERY_CODE_COUNT);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: {
        twoFactorSecret: user.twoFactorPendingSecret,
        twoFactorEnabledAt: new Date(),
        twoFactorPendingSecret: null,
        twoFactorPendingExpiresAt: null,
      },
    });
    await tx.twoFactorRecoveryCode.deleteMany({ where: { userId } });
    await tx.twoFactorRecoveryCode.createMany({
      data: recoveryCodes.map((value) => ({ userId, codeHash: hashCode(value) })),
    });
  });
  return { enabled: true, recoveryCodes };
}

async function disable(userId, password, code) {
  const user = await assertPassword(userId, password);
  if (!user.twoFactorEnabledAt) throw httpError(400, 'Two-factor authentication is not enabled.');
  const secret = user.twoFactorSecret ? decryptSecret(user.twoFactorSecret) : null;
  const totpValid = Boolean(secret && verifyCode(secret, code));
  let recoveryValid = false;
  if (!totpValid) {
    const row = await prisma.twoFactorRecoveryCode.findFirst({
      where: { userId, usedAt: null, codeHash: hashCode(code) },
    });
    if (row) {
      await prisma.twoFactorRecoveryCode.update({ where: { id: row.id }, data: { usedAt: new Date() } });
      recoveryValid = true;
    }
  }
  if (!totpValid && !recoveryValid) throw httpError(400, 'Enter a valid authenticator or recovery code.');
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: {
        twoFactorSecret: null,
        twoFactorEnabledAt: null,
        twoFactorPendingSecret: null,
        twoFactorPendingExpiresAt: null,
      },
    });
    await tx.twoFactorRecoveryCode.deleteMany({ where: { userId } });
  });
  return { enabled: false };
}

async function regenerateRecoveryCodes(userId, password, code) {
  const user = await assertPassword(userId, password);
  if (!user.twoFactorEnabledAt) throw httpError(400, 'Enable two-factor authentication first.');
  const secret = user.twoFactorSecret ? decryptSecret(user.twoFactorSecret) : null;
  if (!secret || !verifyCode(secret, code)) throw httpError(400, 'That authenticator code is invalid or expired.');
  const recoveryCodes = generateRecoveryCodes(RECOVERY_CODE_COUNT);
  await prisma.$transaction(async (tx) => {
    await tx.twoFactorRecoveryCode.deleteMany({ where: { userId } });
    await tx.twoFactorRecoveryCode.createMany({
      data: recoveryCodes.map((value) => ({ userId, codeHash: hashCode(value) })),
    });
  });
  return { recoveryCodes };
}

async function verifyForLogin(userId, code) {
  const user = await userRepository.findById(userId);
  if (!user?.twoFactorEnabledAt || !user.twoFactorSecret) throw httpError(400, 'Two-factor authentication is not active.');
  const secret = decryptSecret(user.twoFactorSecret);
  if (verifyCode(secret, code)) return { method: 'AUTHENTICATOR' };

  const row = await prisma.twoFactorRecoveryCode.findFirst({
    where: { userId, usedAt: null, codeHash: hashCode(code) },
  });
  if (!row) throw httpError(400, 'That code is invalid or expired.');
  await prisma.twoFactorRecoveryCode.update({ where: { id: row.id }, data: { usedAt: new Date() } });
  return { method: 'RECOVERY_CODE' };
}

module.exports = {
  status,
  beginSetup,
  completeSetup,
  disable,
  regenerateRecoveryCodes,
  verifyForLogin,
};
