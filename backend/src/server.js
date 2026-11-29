'use strict';

const { config, assertRequiredEnv } = require('./config/env');
const { prisma } = require('./config/prisma');
const app = require('./app');
const { sendDueEventReminders } = require('./jobs/eventReminders');
const { expireOrders, reconcileRefunds } = require('./services/paymentService');
const emailService = require('./services/emailService');
const { redactSecrets } = require('./utils/log');

const port = config.port;
let server;
let reminderInterval;
let paymentInterval;
let shuttingDown = false;

let canStart = true;
try {
  assertRequiredEnv();
} catch (error) {
  console.error(error.message);
  canStart = false;
}

if (canStart) {
  process.on('SIGINT', () => { void shutdown('SIGINT'); });
  process.on('SIGTERM', () => { void shutdown('SIGTERM'); });
  void startServer();
} else {
  process.exitCode = 1;
}

async function startServer() {
  try {
    await prisma.$connect();
    server = app.listen(port, () => {
      console.log(`API listening at http://localhost:${port}`);
    });
    void sendDueEventReminders().catch((error) => console.error('Event reminder job failed:', redactSecrets(error)));
    reminderInterval = setInterval(() => {
      void sendDueEventReminders().catch((error) => console.error('Event reminder job failed:', redactSecrets(error)));
    }, 60_000);
    reminderInterval.unref();
    void runPaymentJobs().catch((error) => console.error('Payment jobs failed:', redactSecrets(error)));
    paymentInterval = setInterval(() => {
      void runPaymentJobs().catch((error) => console.error('Payment jobs failed:', redactSecrets(error)));
    }, 60_000);
    paymentInterval.unref();
    server.on('error', (error) => {
      console.error(`API failed to listen on port ${port}: ${redactSecrets(error)}`);
      process.exitCode = 1;
      void shutdown();
    });
  } catch (error) {
    console.error('Database connection failed:', redactSecrets(error));
    process.exitCode = 1;
    await prisma.$disconnect().catch(() => {});
  }
}

async function runPaymentJobs() {
  const [expired, refunds, email] = await Promise.all([
    expireOrders(100),
    reconcileRefunds(20),
    emailService.processOutbox(25),
  ]);
  if (expired || refunds.recovered || email.sent || email.failed) {
    console.log(`Payment jobs: ${expired} orders expired, ${refunds.recovered}/${refunds.checked} refunds reconciled, ${email.sent} emails sent, ${email.failed} failed.`);
  }
}

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  if (signal) console.log(`Received ${signal}; shutting down API.`);

  try {
    if (reminderInterval) clearInterval(reminderInterval);
    if (paymentInterval) clearInterval(paymentInterval);
    if (server?.listening) {
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
    await prisma.$disconnect();
  } catch (error) {
    console.error('Error while shutting down API:', redactSecrets(error));
    process.exitCode = 1;
  }
}
