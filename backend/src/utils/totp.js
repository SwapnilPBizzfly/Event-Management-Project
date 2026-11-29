'use strict';

const crypto = require('node:crypto');
const { config } = require('../config/env');

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const DIGITS = 6;
const STEP_SECONDS = 30;
const TOLERANCE = 1;
const ISSUER = 'Eventora';
const PERIOD = STEP_SECONDS;

function base32Encode(buffer) {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += BASE32[(value << (5 - bits)) & 31];
  return output;
}

function base32Decode(secret) {
  const clean = String(secret || '').toUpperCase().replace(/[\s=-]/g, '');
  if (!clean || /[^A-Z2-7]/.test(clean)) throw new Error('Invalid authenticator secret.');
  let bits = 0;
  let value = 0;
  const bytes = [];
  for (const character of clean) {
    value = (value << 5) | BASE32.indexOf(character);
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

function generateSecret() {
  return base32Encode(crypto.randomBytes(20));
}

function codeAt(secret, counter) {
  const key = base32Decode(secret);
  const buffer = Buffer.alloc(8);
  buffer.writeBigUInt64BE(BigInt(counter));
  const digest = crypto.createHmac('sha1', key).update(buffer).digest();
  const offset = digest[digest.length - 1] & 15;
  const binary = ((digest[offset] & 127) << 24)
    | (digest[offset + 1] << 16)
    | (digest[offset + 2] << 8)
    | digest[offset + 3];
  return String(binary % 10 ** DIGITS).padStart(DIGITS, '0');
}

function currentCode(secret) {
  return codeAt(secret, Math.floor(Date.now() / 1000 / STEP_SECONDS));
}

function verifyCode(secret, code) {
  const candidate = String(code || '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(candidate)) return false;
  const counter = Math.floor(Date.now() / 1000 / STEP_SECONDS);
  for (let delta = -TOLERANCE; delta <= TOLERANCE; delta += 1) {
    const expected = codeAt(secret, counter + delta);
    if (crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(candidate))) return true;
  }
  return false;
}

function otpauthUrl(optionsOrSecret, email, issuer = ISSUER) {
  const options = typeof optionsOrSecret === 'string'
    ? { secret: optionsOrSecret, email, issuer }
    : optionsOrSecret;
  const label = `${options.issuer || ISSUER}:${options.email}`;
  const query = new URLSearchParams({
    secret: options.secret,
    issuer: options.issuer || ISSUER,
    algorithm: 'SHA1',
    digits: String(DIGITS),
    period: String(STEP_SECONDS),
  });
  return `otpauth://totp/${encodeURIComponent(label)}?${query.toString()}`;
}

function encryptionKey() {
  const source = config.twoFactorEncryptionKey || config.jwtSecret;
  if (!source) throw new Error('A JWT_SECRET or TWO_FACTOR_ENCRYPTION_KEY is required to protect 2FA secrets.');
  return crypto.createHash('sha256').update(source).digest();
}

function encryptSecret(secret) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(String(secret), 'utf8'), cipher.final()]);
  return `v1.${iv.toString('base64url')}.${cipher.getAuthTag().toString('base64url')}.${encrypted.toString('base64url')}`;
}

function decryptSecret(value) {
  const [version, ivPart, tagPart, payload] = String(value || '').split('.');
  if (version !== 'v1' || !ivPart || !tagPart || !payload) throw new Error('Stored authenticator secret is invalid.');
  const decipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(ivPart, 'base64url'));
  decipher.setAuthTag(Buffer.from(tagPart, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(payload, 'base64url')), decipher.final()]).toString('utf8');
}

function hashCode(code) {
  const normalised = String(code || '').replace(/[\s-]/g, '').toUpperCase();
  return crypto.createHash('sha256').update(normalised).digest('hex');
}

function generateRecoveryCodes(count = 8) {
  return Array.from({ length: count }, () => {
    const value = crypto.randomBytes(5).toString('hex').toUpperCase();
    return `${value.slice(0, 5)}-${value.slice(5, 10)}`;
  });
}

module.exports = {
  ISSUER,
  PERIOD,
  generateSecret,
  currentCode,
  verifyCode,
  otpauthUrl,
  encryptSecret,
  decryptSecret,
  hashCode,
  hashRecoveryCode: hashCode,
  generateRecoveryCodes,
};
