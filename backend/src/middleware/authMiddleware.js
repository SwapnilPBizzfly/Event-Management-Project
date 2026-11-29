const jwt = require('jsonwebtoken');
const userRepository = require('../repositories/userRepository');
const { config } = require('../config/env');

async function tokenMatchesPassword(payload) {
  if (!payload?.pwd) return true;
  const stored = await userRepository.findPasswordStampById(payload.sub);
  return Boolean(stored?.password?.startsWith(payload.pwd));
}

async function authenticate(req, res, next) {
  try {
    const [scheme, token] = String(req.headers.authorization || '').split(' ');
    if (scheme !== 'Bearer' || !token) return res.status(401).json({ success: false, message: 'Authentication required' });
    const payload = jwt.verify(token, config.jwtSecret);
    if (!(await tokenMatchesPassword(payload))) return res.status(401).json({ success: false, message: 'Password changed. Please log in again.' });
    const user = await userRepository.findAuthById(payload.sub);
    if (!user) return res.status(401).json({ success: false, message: 'Account not found' });
    if (!user.isActive) return res.status(403).json({ success: false, message: 'This account is inactive. Contact platform support.' });
    req.user = user; next();
  } catch { res.status(401).json({ success: false, message: 'Invalid or expired token' }); }
}
async function optionalAuthenticate(req, _res, next) {
  const [scheme, token] = String(req.headers.authorization || '').split(' ');
  if (scheme === 'Bearer' && token) {
    try {
      const payload = jwt.verify(token, config.jwtSecret);
      if (await tokenMatchesPassword(payload)) {
        const user = await userRepository.findAuthById(payload.sub);
        if (user?.isActive) req.user = user;
      }
    } catch {
      // Public routes remain available when no valid session is supplied.
    }
  }
  next();
}

module.exports = { authenticate, optionalAuthenticate };
