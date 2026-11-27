require('dotenv').config();
const app = require('./app');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const port = process.env.PORT || 5000;
if (!process.env.DATABASE_URL || !process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  console.error('DATABASE_URL and a JWT_SECRET of at least 32 characters are required in .env');
  process.exit(1);
}
prisma.$connect().then(() => app.listen(port, () => console.log(`API listening at http://localhost:${port}`))).catch((error) => { console.error('Database connection failed:', error.message); process.exit(1); });
process.on('SIGINT', async () => { await prisma.$disconnect(); process.exit(0); });
