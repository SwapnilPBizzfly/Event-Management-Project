'use strict';

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { config } = require('./config/env');
const authRoutes = require('./routes/authRoutes');
const eventRoutes = require('./routes/eventRoutes');
const registrationRoutes = require('./routes/registrationRoutes');
const organizerRoutes = require('./routes/organizerRoutes');
const platformRoutes = require('./routes/platformRoutes');
const participantRoutes = require('./routes/participantRoutes');
const ticketRoutes = require('./routes/ticketRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const webhookRoutes = require('./routes/webhookRoutes');
const eventImageService = require('./services/eventImageService');
const { errorHandler } = require('./middleware/errorMiddleware');

const app = express();
// Render terminates TLS at its edge. Trusting one hop keeps rate limits keyed
// to the client IP rather than the proxy address. Keep it off locally so a
// client cannot spoof its IP with X-Forwarded-For.
if (config.nodeEnv === 'production') app.set('trust proxy', 1);

// CLIENT_URL may hold more than one origin (for example production plus a
// Vercel preview URL). Localhost origins are only convenient in development.
const configuredOrigins = String(config.clientUrl || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
const allowedOrigins = [...new Set([
  ...configuredOrigins,
  ...(config.nodeEnv === 'production' ? [] : ['http://localhost:5174', 'http://127.0.0.1:5174']),
])];

app.use(helmet());
app.use(cors({ origin: allowedOrigins }));

// Generated cover names are opaque UUIDs, so this mount cannot be enumerated.
// It is read-only, has no directory listing, and is safe for public event art.
// CORP is relaxed only for these public assets; the SPA loads them cross-origin.
app.use(eventImageService.STATIC_PREFIX, express.static(eventImageService.UPLOAD_DIR, {
  dotfiles: 'deny',
  index: false,
  fallthrough: true,
  immutable: true,
  maxAge: '1y',
  setHeaders(res) {
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  },
}));

// Broad protection for every state-changing API request. Individual routes
// with tighter requirements add their own limiter on top of this one.
const writeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: config.nodeEnv === 'test' ? 5000 : 300,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests. Please try again shortly.' },
});
app.use('/api', (req, res, next) => {
  // Provider webhooks have their own signature verification/idempotency and
  // must not be throttled by the browser-oriented write limiter.
  if (req.path === '/payments/webhook') return next();
  return ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)
    ? writeLimiter(req, res, next)
    : next();
});

// Webhook signatures cover raw bytes. Parse this one route before express.json
// so the exact provider payload is available for HMAC verification.
app.use('/api/payments/webhook', express.raw({ type: () => true, limit: '1mb' }), webhookRoutes);
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => res.json({ success: true, status: 'ok' }));

// Login/register stay tightly limited, but session restoration (/auth/me) is
// a read-only request made on every authenticated page load, so it needs a
// separate, higher ceiling to avoid locking out normal SPA navigation.
const authCredentialsLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 100 });
const sessionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: config.nodeEnv === 'test' ? 5000 : 600,
});
app.use('/api/auth', (req, res, next) => (
  req.path === '/me' ? sessionLimiter(req, res, next) : authCredentialsLimiter(req, res, next)
), authRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/registrations', registrationRoutes);
app.use('/api/tickets', ticketRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/organizer', organizerRoutes);
app.use('/api/participant', participantRoutes);
app.use('/api', platformRoutes);

app.use((_req, res) => res.status(404).json({ success: false, message: 'Route not found' }));
app.use(errorHandler);

module.exports = app;
