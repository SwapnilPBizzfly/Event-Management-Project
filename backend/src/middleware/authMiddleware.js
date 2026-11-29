const jwt = require('jsonwebtoken');
const userRepository = require('../repositories/userRepository');
const sessionService = require('../services/sessionService');
const { config } = require('../config/env');
const { httpError } = require('../utils/httpError');

async function tokenMatchesPassword(payload) {
  if (!payload?.pwd) return true;
  const stored = await userRepository.findPasswordStampById(payload.sub);
  return Boolean(stored?.password?.startsWith(payload.pwd));
}

async function resolveToken(req, token) {
  const payload = jwt.verify(token, config.jwtSecret);
  // Short-lived 2FA challenge tokens are only accepted by the verification
  // endpoint, never by authenticated APIs.
  if (payload?.purpose) throw httpError(401, 'Complete two-factor verification to continue.');
  if (!(await tokenMatchesPassword(payload))) {
    throw httpError(401, 'Password changed. Please log in again.');
  }
  const user = await userRepository.findAuthById(payload.sub);
  if (!user) throw httpError(401, 'Account not found');
  if (!user.isActive) throw httpError(403, 'This account is inactive. Contact platform support.');
  await sessionService.assertActive(token, payload);
  req.user = user;
  req.auth = { token, payload };
}

async function authenticate(req, res, next) {
  try {
    const [scheme, token] = String(req.headers.authorization || '').split(' ');
    if (scheme !== 'Bearer' || !token) return res.status(401).json({ success: false, message: 'Authentication required' });
    await resolveToken(req, token);
    return next();
  } catch (error) {
    const status = error.status || 401;
    return res.status(status).json({ success: false, message: error.message || 'Invalid or expired token' });
  }
}

async function optionalAuthenticate(req, _res, next) {
  const [scheme, token] = String(req.headers.authorization || '').split(' ');
  if (scheme === 'Bearer' && token) {
    try {
      await resolveToken(req, token);
    } catch {
      // Public routes remain available when no valid session is supplied.
      delete req.user;
      delete req.auth;
    }
  }
  next();
}

module.exports = { authenticate, optionalAuthenticate };
