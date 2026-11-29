require('../src/config/env');
const bcrypt = require('bcryptjs');
const { prisma } = require('../src/config/prisma');
async function main() {
  if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD || !process.env.ADMIN_NAME) {
    console.log('Seed skipped. Set ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD to provision the organizer and demo events.'); return;
  }
  if (process.env.ADMIN_PASSWORD.length < 12) throw new Error('ADMIN_PASSWORD must be at least 12 characters.');
  const email = process.env.ADMIN_EMAIL.toLowerCase();
  const admin = await prisma.user.upsert({ where: { email }, update: { name: process.env.ADMIN_NAME, password: await bcrypt.hash(process.env.ADMIN_PASSWORD, 12), role: 'ADMIN' }, create: { name: process.env.ADMIN_NAME, email, password: await bcrypt.hash(process.env.ADMIN_PASSWORD, 12), role: 'ADMIN' } });
  if (process.env.SUPER_ADMIN_EMAIL && process.env.SUPER_ADMIN_PASSWORD && process.env.SUPER_ADMIN_NAME) {
    if (process.env.SUPER_ADMIN_PASSWORD.length < 12) throw new Error('SUPER_ADMIN_PASSWORD must be at least 12 characters.');
    const superEmail = process.env.SUPER_ADMIN_EMAIL.toLowerCase();
    await prisma.user.upsert({
      where: { email: superEmail },
      update: {
        name: process.env.SUPER_ADMIN_NAME,
        password: await bcrypt.hash(process.env.SUPER_ADMIN_PASSWORD, 12),
        role: 'SUPER_ADMIN',
        isActive: true,
      },
      create: {
        name: process.env.SUPER_ADMIN_NAME,
        email: superEmail,
        password: await bcrypt.hash(process.env.SUPER_ADMIN_PASSWORD, 12),
        role: 'SUPER_ADMIN',
        isActive: true,
      },
    });
    console.log(`Super admin ready: ${superEmail}.`);
  }
  const existing = await prisma.event.count({ where: { organizerId: admin.id } });
  if (!existing) {
    const dates = [14, 28, 45];
    const samples = [
      { title: 'Good Ideas, Better Coffee', description: 'A relaxed morning of fresh thinking, warm coffee, and conversations that keep going long after the last cup.', location: 'The Commons, Brooklyn', capacity: 42 },
      { title: 'Sunday Table: A Dinner Club', description: 'Pull up a chair for a long-table dinner with seasonal plates, thoughtful company, and room for new friends.', location: 'Olive & Rye, Manhattan', capacity: 24 },
      { title: 'Make Something Together', description: 'An easygoing creative workshop for curious people. Bring your hands, an open mind, and leave with something made.', location: 'Studio Nine, Queens', capacity: 30 },
    ];
    for (let i = 0; i < samples.length; i++) await prisma.event.create({ data: { ...samples[i], eventDate: new Date(Date.now() + dates[i] * 86400000), organizerId: admin.id } });
  }
  console.log(`Organizer ready: ${admin.email}. Event samples are in the database; add ticket categories before selling tickets.`);
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
