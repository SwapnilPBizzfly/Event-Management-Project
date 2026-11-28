require('dotenv').config();

const { PrismaClient } = require('@prisma/client');
const app = require('./app');

const prisma = new PrismaClient();
const port = Number(process.env.PORT) || 8080;
let server;
let shuttingDown = false;

if (!process.env.DATABASE_URL || !process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  console.error('DATABASE_URL and a JWT_SECRET of at least 32 characters are required in .env');
  process.exitCode = 1;
} else {
  process.on('SIGINT', () => { void shutdown('SIGINT'); });
  process.on('SIGTERM', () => { void shutdown('SIGTERM'); });
  void startServer();
}

async function startServer() {
  try {
    await prisma.$connect();
    server = app.listen(port, () => {
      console.log(`API listening at http://localhost:${port}`);
    });
    server.on('error', (error) => {
      console.error(`API failed to listen on port ${port}: ${error.message}`);
      process.exitCode = 1;
      void shutdown();
    });
  } catch (error) {
    console.error('Database connection failed:', error.message);
    process.exitCode = 1;
    await prisma.$disconnect().catch(() => {});
  }
}

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  if (signal) console.log(`Received ${signal}; shutting down API.`);

  try {
    if (server?.listening) {
      await new Promise((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve());
      });
    }
    await prisma.$disconnect();
  } catch (error) {
    console.error('Error while shutting down API:', error.message);
    process.exitCode = 1;
  }
}
