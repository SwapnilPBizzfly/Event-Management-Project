'use strict';

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const userRepository = require('../repositories/userRepository');
const sessionService = require('./sessionService');
const twoFactorService = require('./twoFactorService');
const { config } = require('../config/env');
const { httpError } = require('../utils/httpError');
const { isOrganizer, isParticipant } = require('../utils/roles');

const SESSION_DAYS = 7;
const CHALLENGE_MINUTES = 5;

// Explicit allow-list: database rows contain password hashes and encrypted
// authenticator secrets, which must never leave the service layer.
function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    mobile: user.mobile ?? null,
    role: user.role,
    isActive: user.isActive,
    createdAt: user.createdAt,
    designation: user.designation ?? null,
    location: user.location ?? null,
    organizerStatus: user.organizerStatus ?? null,
    emailVerifiedAt: user.emailVerifiedAt ?? null,
    phoneVerifiedAt: user.phoneVerifiedAt ?? null,
    twoFactorEnabled: Boolean(user.twoFactorEnabledAt),
    hasPhoto: Boolean(user.photoUrl),
  };
}

async function register(input) {
  const existing = await userRepository.findByEmail(input.email);
  if (existing) throw httpError(409, 'An account with this email already exists');
  const user = await userRepository.create({
    ...input,
    password: await bcrypt.hash(input.password, 12),
    role: 'PARTICIPANT',
  });
  return publicUser(user);
}

// Organizer signup is self-service: the account is active immediately and can
// publish events without a separate platform approval step.
async function registerOrganizer(input) {
  const existing = await userRepository.findByEmail(input.email);
  if (existing) throw httpError(409, 'An account with this email already exists');
  const user = await userRepository.create({
    ...input,
    password: await bcrypt.hash(input.password, 12),
    role: 'ORGANIZER',
    isActive: true,
    organizerStatus: 'APPROVED',
    organizerApprovedAt: new Date(),
  });
  return publicUser(user);
}

function assertLoginEligible(user) {
  if (!user.isActive) throw httpError(403, 'This account is inactive. Contact support.');
  if (!isOrganizer(user.role) && !isParticipant(user.role)) {
    throw httpError(403, 'This account role is not enabled.');
  }
}

async function issueSession(user, meta) {
  const sid = require('node:crypto').randomUUID();
  const token = jwt.sign(
    { sub: user.id, pwd: user.password.slice(0, 16), sid },
    config.jwtSecret,
    { expiresIn: `${SESSION_DAYS}d` },
  );
  const decoded = jwt.decode(token);
  await sessionService.create({
    userId: user.id,
    token,
    meta,
    expiresAt: new Date(decoded.exp * 1000),
  });
  return { token, user: publicUser(user) };
}

async function login(input, meta = {}) {
  const user = await userRepository.findByEmail(input.email);
  if (!user || !(await bcrypt.compare(input.password, user.password))) {
    throw httpError(401, 'Email or password is incorrect');
  }
  assertLoginEligible(user);

  if (user.twoFactorEnabledAt) {
    const challengeToken = jwt.sign(
      { sub: user.id, pwd: user.password.slice(0, 16), purpose: 'two-factor-login' },
      config.jwtSecret,
      { expiresIn: `${CHALLENGE_MINUTES}m` },
    );
    return { requiresTwoFactor: true, challengeToken, email: user.email };
  }
  return issueSession(user, meta);
}

async function verifyTwoFactorLogin(input, meta = {}) {
  let payload;
  try {
    payload = jwt.verify(input.challengeToken, config.jwtSecret);
  } catch {
    throw httpError(401, 'The verification window expired. Please log in again.');
  }
  if (payload.purpose !== 'two-factor-login') throw httpError(400, 'Invalid verification request.');
  const user = await userRepository.findById(payload.sub);
  if (!user || !user.password.startsWith(payload.pwd || '')) {
    throw httpError(401, 'Please log in again.');
  }
  assertLoginEligible(user);
  await twoFactorService.verifyForLogin(user.id, input.code);
  return issueSession(user, meta);
}

module.exports = { register, registerOrganizer, login, verifyTwoFactorLogin, publicUser };
