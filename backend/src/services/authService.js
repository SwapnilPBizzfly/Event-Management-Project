'use strict';

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const userRepository = require('../repositories/userRepository');
const { config } = require('../config/env');
const { httpError } = require('../utils/httpError');
const { isOrganizer, isParticipant } = require('../utils/roles');

function publicUser({ password, photoUrl, ...user }) {
  return user;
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

async function login(input) {
  const user = await userRepository.findByEmail(input.email);
  if (!user || !(await bcrypt.compare(input.password, user.password))) {
    throw httpError(401, 'Email or password is incorrect');
  }
  if (!user.isActive) throw httpError(403, 'This account is inactive. Contact support.');
  if (!isOrganizer(user.role) && !isParticipant(user.role)) {
    throw httpError(403, 'This account role is not enabled.');
  }
  const token = jwt.sign({ sub: user.id, pwd: user.password.slice(0, 16) }, config.jwtSecret, { expiresIn: '7d' });
  return { token, user: publicUser(user) };
}

module.exports = { register, registerOrganizer, login, publicUser };
