const { PrismaClient, Prisma } = require('@prisma/client');
const prisma = new PrismaClient();
async function registerForEvent(eventId, participantId) {
  return prisma.$transaction(async (tx) => {
    const events = await tx.$queryRaw(Prisma.sql`SELECT id, capacity, event_date FROM events WHERE id = ${eventId}::uuid FOR UPDATE`);
    const event = events[0]; if (!event) { const e = new Error('Event not found'); e.status = 404; throw e; }
    if (event.event_date <= new Date()) { const e = new Error('Registration for this event is closed'); e.status = 400; throw e; }
    const prior = await tx.registration.findUnique({ where: { eventId_participantId: { eventId, participantId } } });
    if (prior?.status === 'REGISTERED') { const e = new Error('You are already registered for this event'); e.status = 409; throw e; }
    const count = await tx.registration.count({ where: { eventId, status: 'REGISTERED' } });
    if (count >= event.capacity) { const e = new Error('This event has reached its capacity'); e.status = 409; throw e; }
    return prior ? tx.registration.update({ where: { id: prior.id }, data: { status: 'REGISTERED', registeredAt: new Date() } }) : tx.registration.create({ data: { eventId, participantId } });
  });
}
module.exports = { registerForEvent };
