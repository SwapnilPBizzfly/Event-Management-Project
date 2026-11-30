require('../src/config/env');
const { prisma } = require('../src/config/prisma');
const samples = [
  { title: 'TEST EVENT 01 - Product Design Meetup', type: 'Networking', city: 'Brooklyn', venue: 'The Commons', days: 7, capacity: 80 },
  { title: 'TEST EVENT 02 - Community Coffee Morning', type: 'Social', city: 'Manhattan', venue: 'Groundswell Cafe', days: 12, capacity: 35 },
  { title: 'TEST EVENT 03 - React Workshop', type: 'Workshop', city: 'Queens', venue: 'Studio Nine', days: 18, capacity: 24 },
  { title: 'TEST EVENT 04 - Startup Pitch Night', type: 'Business', city: 'Brooklyn', venue: 'Foundry Hall', days: 25, capacity: 120 },
  { title: 'TEST EVENT 05 - Urban Photography Walk', type: 'Arts', city: 'Manhattan', venue: 'Washington Square', days: 32, capacity: 40 },
  { title: 'TEST EVENT 06 - Community Garden Day', type: 'Community', city: 'Queens', venue: 'Riverside Garden', days: 40, capacity: 60 },
  { title: 'TEST EVENT 07 - Accessible Product Design', type: 'Workshop', city: 'Brooklyn', venue: 'Eventora Studio', days: 48, capacity: 30 },
  { title: 'TEST EVENT 08 - Local Makers Market', type: 'Market', city: 'Manhattan', venue: 'Market Square', days: 56, capacity: 200 },
  { title: 'TEST EVENT 09 - Winter Music Social', type: 'Music', city: 'Queens', venue: 'The Listening Room', days: 64, capacity: 90 },
  { title: 'TEST EVENT 10 - Volunteer Appreciation', type: 'Community', city: 'Brooklyn', venue: 'Harbor Center', days: 72, capacity: 75 },
];

async function main() {
  if (process.env.NODE_ENV === 'production'
    && String(process.env.ALLOW_TEST_DATA || '').toLowerCase() !== 'true') {
    console.log('Test-event seed skipped: set ALLOW_TEST_DATA=true to create test records in production.');
    return;
  }
  const organizerEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (!organizerEmail) throw new Error('Set ADMIN_EMAIL in .env to associate test events with the organizer.');
  const organizer = await prisma.user.findUnique({ where: { email: organizerEmail }, select: { id: true } });
  if (!organizer) throw new Error('The organizer configured by ADMIN_EMAIL was not found. Run the standard database seed first.');

  let created = 0;
  for (const sample of samples) {
    const exists = await prisma.event.findFirst({ where: { organizerId: organizer.id, title: sample.title }, select: { id: true } });
    if (exists) continue;
    const start = new Date(Date.now() + sample.days * 24 * 60 * 60 * 1000);
    start.setUTCHours(17, 0, 0, 0);
    const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
    const deadline = new Date(start.getTime() - 24 * 60 * 60 * 1000);
    await prisma.event.create({ data: {
      title: sample.title,
      description: `Testing record for ${sample.type.toLowerCase()} event browsing, search, filters, and organizer dashboards.`,
      eventDate: start,
      endAt: end,
      registrationDeadline: deadline,
      eventType: sample.type,
      location: `${sample.venue}, ${sample.city}`,
      venueName: sample.venue,
      address: `100 Eventora Test Avenue, ${sample.city}`,
      city: sample.city,
      capacity: sample.capacity,
      status: 'PUBLISHED',
      organizerId: organizer.id,
    } });
    created += 1;
  }
  const total = await prisma.event.count({ where: { organizerId: organizer.id, title: { startsWith: 'TEST EVENT ' } } });
  console.log(`Created ${created} test events; ${total} labeled test events are now available.`);
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; }).finally(() => prisma.$disconnect());
