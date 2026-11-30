'use strict';

const path = require('node:path');
const dotenv = require('dotenv');

const PROJECT_ROOT = path.resolve(__dirname, '..', '..', '..');
const BACKEND_ROOT = path.resolve(__dirname, '..', '..');

// The root .env is the canonical local development file. A backend .env can
// override it for isolated backend deployments; existing process variables
// always take precedence over both files.
dotenv.config({ path: path.join(PROJECT_ROOT, '.env') });
dotenv.config({ path: path.join(BACKEND_ROOT, '.env') });

function readPort(value, fallback) {
  const port = Number(value);
  return Number.isInteger(port) && port > 0 && port <= 65535 ? port : fallback;
}

const config = Object.freeze({
  nodeEnv: process.env.NODE_ENV || 'development',
  port: readPort(process.env.PORT, 8080),
  clientUrl: process.env.CLIENT_URL || 'http://127.0.0.1:5174',
  // Optional public API origin used when serializing absolute asset URLs.
  // Useful behind a reverse proxy; the request origin is used when omitted.
  publicApiUrl: process.env.PUBLIC_API_URL || '',
  jwtSecret: process.env.JWT_SECRET || '',
  // Optional dedicated key for encrypting TOTP secrets. In development we
  // derive a stable key from JWT_SECRET; production deployments should set it.
  twoFactorEncryptionKey: process.env.TWO_FACTOR_ENCRYPTION_KEY || '',
  databaseUrl: process.env.DATABASE_URL || '',
  razorpayKeyId: process.env.RAZORPAY_KEY_ID || '',
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || '',
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
  // SMTP is optional: in-app notices are always written; email is queued and
  // delivered by the outbox worker when these settings are present.
  smtpHost: process.env.SMTP_HOST || '',
  smtpPort: readPort(process.env.SMTP_PORT, 587),
  smtpSecure: String(process.env.SMTP_SECURE || '').toLowerCase() === 'true',
  smtpUser: process.env.SMTP_USER || '',
  smtpPassword: process.env.SMTP_PASSWORD || '',
  mailFrom: process.env.MAIL_FROM || process.env.SMTP_USER || '',
  projectRoot: PROJECT_ROOT,
  backendRoot: BACKEND_ROOT,
});

function assertRequiredEnv() {
  if (!config.databaseUrl || !config.jwtSecret || config.jwtSecret.length < 32) {
    throw new Error('DATABASE_URL and a JWT_SECRET of at least 32 characters are required in .env');
  }
}

module.exports = { config, assertRequiredEnv, PROJECT_ROOT, BACKEND_ROOT };
