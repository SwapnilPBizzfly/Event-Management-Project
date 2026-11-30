require('../src/config/env');
const bcrypt = require('bcryptjs');
const { prisma } = require('../src/config/prisma');
async function main() {
  if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD || !process.env.ADMIN_NAME) {
    console.log('Seed skipped. Set ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD to provision the organizer and demo events.'); return;
  }
  if (process.env.ADMIN_PASSWORD.length < 12) throw new Error('ADMIN_PASSWORD must be at least 12 characters.');
  const email = process.env.ADMIN_EMAIL.toLowerCase();
  const organizer = await prisma.user.upsert({
    where: { email },
    update: { name: process.env.ADMIN_NAME, password: await bcrypt.hash(process.env.ADMIN_PASSWORD, 12), role: 'ORGANIZER', isActive: true, organizerStatus: 'APPROVED' },
    create: { name: process.env.ADMIN_NAME, email, password: await bcrypt.hash(process.env.ADMIN_PASSWORD, 12), role: 'ORGANIZER', isActive: true, organizerStatus: 'APPROVED' },
  });
  const allowDemoData = String(process.env.ALLOW_DEMO_DATA || '').toLowerCase() === 'true';
  const inProduction = process.env.NODE_ENV === 'production';
  const existing = await prisma.event.count({ where: { organizerId: organizer.id } });
  if (!existing && (!inProduction || allowDemoData)) {
    const dates = [14, 28, 45];
    const samples = [
      { title: 'Good Ideas, Better Coffee', description: 'A relaxed morning of fresh thinking, warm coffee, and conversations that keep going long after the last cup.', location: 'The Commons, Brooklyn', capacity: 42 },
      { title: 'Sunday Table: A Dinner Club', description: 'Pull up a chair for a long-table dinner with seasonal plates, thoughtful company, and room for new friends.', location: 'Olive & Rye, Manhattan', capacity: 24 },
      { title: 'Make Something Together', description: 'An easygoing creative workshop for curious people. Bring your hands, an open mind, and leave with something made.', location: 'Studio Nine, Queens', capacity: 30 },
    ];
    for (let i = 0; i < samples.length; i++) await prisma.event.create({ data: { ...samples[i], eventDate: new Date(Date.now() + dates[i] * 86400000), organizerId: organizer.id, status: 'PUBLISHED' } });
  }
  if (inProduction && !allowDemoData) {
    console.log('Sample events skipped in production. Set ALLOW_DEMO_DATA=true to create them.');
  }
  const sampleNote = inProduction && !allowDemoData
    ? ' Sample events were not created.'
    : ' Event samples are in the database; add ticket categories before selling tickets.';
  console.log(`Organizer ready: ${organizer.email}.${sampleNote}`);
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
