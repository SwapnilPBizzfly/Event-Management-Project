'use strict';

const crypto = require('node:crypto');

// The raw JWT is never persisted. A digest lets us correlate a request token
// with its tracked session without giving the database a bearer credential.
function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function clip(value, max) {
  const text = String(value || '').replace(/[\r\n\t]+/g, ' ').trim();
  return text ? text.slice(0, max) : null;
}

function parseUserAgent(value) {
  const raw = String(value || '');
  if (!raw) return { deviceLabel: null, browser: null, os: null };

  let browser = null;
  if (/Edg\//i.test(raw)) browser = 'Edge';
  else if (/OPR\//i.test(raw)) browser = 'Opera';
  else if (/Firefox\//i.test(raw)) browser = 'Firefox';
  else if (/Chrome\//i.test(raw)) browser = 'Chrome';
  else if (/Safari\//i.test(raw)) browser = 'Safari';

  let os = null;
  if (/Windows/i.test(raw)) os = 'Windows';
  else if (/Android/i.test(raw)) os = 'Android';
  else if (/iPhone|iPad|iOS/i.test(raw)) os = 'iOS';
  else if (/Mac OS X|Macintosh/i.test(raw)) os = 'macOS';
  else if (/Linux/i.test(raw)) os = 'Linux';

  const mobile = /Android|iPhone|iPad/i.test(raw);
  const tablet = /iPad|Tablet/i.test(raw);
  const deviceLabel = tablet ? 'Tablet' : mobile ? 'Mobile device' : os ? `${os} computer` : 'Unknown device';
  return { deviceLabel, browser, os };
}

function requestMeta(req) {
  const forwarded = String(req.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
  const parsed = parseUserAgent(req.headers?.['user-agent']);
  return {
    userAgent: clip(req.headers?.['user-agent'], 2000),
    ipAddress: clip(forwarded || req.ip || req.socket?.remoteAddress, 64),
    ...parsed,
  };
}

module.exports = { hashToken, parseUserAgent, requestMeta };
