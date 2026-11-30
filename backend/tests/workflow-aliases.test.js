'use strict';

require('../src/config/env');
const crypto = require('node:crypto');
const request = require('supertest');
const app = require('../src/app');
const { prisma } = require('../src/config/prisma');

const suffix = `${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
const createdUserIds = [];
let organizerToken, otherOrganizerToken, participantToken;
let participant;
let freeEvent, venueEvent;

async function createUser(role, label) {
  const email = `${label.toLowerCase().replace(/[^a-z0-9]+/g, '')}-${suffix}@example.test`;
  const response = await request(app).post('/api/auth/register').send({ name: label, email, password: 'StrongPass123!' });
  expect(response.status).toBe(201);
  const user = response.body.data.user;
  createdUserIds.push(user.id);
  await prisma.user.update({ where: { id: user.id }, data: { role, mobile: '9876543210', isActive: true } });
  const login = await request(app).post('/api/auth/login').send({ email, password: 'StrongPass123!' });
  expect(login.status).toBe(200);
  return { user, token: login.body.data.token };
}

async function createEvent(title, extra = {}) {
  const starts = Date.now() + 5 * 86_400_000;
  const response = await request(app).post('/api/events').set('Authorization', `Bearer ${organizerToken}`).send({
    title: `${title} ${suffix}`,
    description: 'Workflow alias integration check.',
    eventDate: new Date(starts).toISOString(),
    endAt: new Date(starts + 3_600_000).toISOString(),
    registrationDeadline: new Date(starts - 3_600_000).toISOString(),
    location: 'Test city',
    capacity: 20,
    ...extra,
  });
  expect(response.status).toBe(201);
  return response.body.data.event;
}

beforeAll(async () => {
  ({ token: organizerToken } = await createUser('ORGANIZER', 'Workflow Organizer'));
  ({ token: otherOrganizerToken } = await createUser('ORGANIZER', 'Workflow Other Organizer'));
  ({ user: participant, token: participantToken } = await createUser('PARTICIPANT', 'Workflow Participant'));
  freeEvent = await createEvent('Free workflow event');
  venueEvent = await createEvent('Venue workflow event', { collectMoney: true, amountPerPerson: 500 });
});

afterAll(async () => {
  const ids = createdUserIds.filter(Boolean);
  if (!ids.length) return prisma.$disconnect();
  const events = await prisma.event.findMany({ where: { organizerId: { in: ids } }, select: { id: true } });
  const eventIds = events.map((row) => row.id);
  await prisma.digitalTicket.deleteMany({ where: { registration: { eventId: { in: eventIds } } } });
  await prisma.registration.deleteMany({ where: { eventId: { in: eventIds } } });
  await prisma.order.deleteMany({ where: { eventId: { in: eventIds } } });
  await prisma.ticketCategory.deleteMany({ where: { eventId: { in: eventIds } } });
  await prisma.activityLog.deleteMany({ where: { adminId: { in: ids } } });
  await prisma.event.deleteMany({ where: { id: { in: eventIds } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
  await prisma.$disconnect();
});

describe('requested API aliases and registration workflow', () => {
  it('exposes organizer ticket aliases backed by the existing service', async () => {
    const created = await request(app).post(`/api/organizer/events/${freeEvent.id}/tickets`)
      .set('Authorization', `Bearer ${organizerToken}`)
      .send({
        ticketName: `Alias ticket ${suffix}`, ticketDescription: 'Alias test', ticketType: 'FREE',
        ticketPrice: 0, totalQuantity: 10, status: 'ACTIVE',
      });
    expect(created.status).toBe(201);
    const ticketId = created.body.data.ticket.id;

    const listed = await request(app).get(`/api/organizer/events/${freeEvent.id}/tickets`).set('Authorization', `Bearer ${organizerToken}`);
    expect(listed.status).toBe(200);
    expect(listed.body.data.tickets.map((row) => row.id)).toContain(ticketId);

    const updated = await request(app).put(`/api/organizer/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${organizerToken}`)
      .send({ ticketName: `Alias ticket ${suffix}`, ticketType: 'FREE', ticketPrice: 0, totalQuantity: 12, status: 'ACTIVE' });
    expect(updated.status).toBe(200);

    const removed = await request(app).delete(`/api/organizer/tickets/${ticketId}`).set('Authorization', `Bearer ${organizerToken}`);
    expect(removed.status).toBe(200);
  });

  it('registers a participant through the requested participant alias', async () => {
    const response = await request(app).post('/api/participant/registrations')
      .set('Authorization', `Bearer ${participantToken}`)
      .send({ eventId: freeEvent.id, quantity: 1 });
    expect(response.status).toBe(201);
    expect(response.body.data.registration).toMatchObject({ eventId: freeEvent.id, status: 'REGISTERED' });

    const mine = await request(app).get('/api/participant/registrations').set('Authorization', `Bearer ${participantToken}`);
    expect(mine.status).toBe(200);
    expect(mine.body.data.registrations.map((row) => row.id)).toContain(response.body.data.registration.id);

    const detail = await request(app).get(`/api/participant/registrations/${response.body.data.registration.id}`)
      .set('Authorization', `Bearer ${participantToken}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.registration.event.title).toBe(freeEvent.title);
  });

  it('exposes participant event and payment aliases without duplicate business logic', async () => {
    const events = await request(app).get(`/api/participant/events?q=${encodeURIComponent(suffix)}&limit=50`).set('Authorization', `Bearer ${participantToken}`);
    expect(events.status).toBe(200);
    expect(events.body.data.events.map((row) => row.id)).toContain(freeEvent.id);

    const detail = await request(app).get(`/api/participant/events/${freeEvent.id}`).set('Authorization', `Bearer ${participantToken}`);
    expect(detail.status).toBe(200);

    const tickets = await request(app).get(`/api/participant/events/${freeEvent.id}/tickets`).set('Authorization', `Bearer ${participantToken}`);
    expect(tickets.status).toBe(200);

    const payments = await request(app).get('/api/participant/payments').set('Authorization', `Bearer ${participantToken}`);
    expect(payments.status).toBe(200);
    expect(payments.body.data).toHaveProperty('orders');

    const createOrder = await request(app).post('/api/payments/create-order')
      .set('Authorization', `Bearer ${participantToken}`)
      .send({ eventId: freeEvent.id, ticketCategoryId: crypto.randomUUID(), quantity: 1 });
    expect([201, 400, 404, 409, 503]).toContain(createOrder.status);
    expect(createOrder.body.message).not.toBe('Route not found');
  });

  it('lists organizer participants and payments with ownership enforced', async () => {
    const participants = await request(app).get('/api/organizer/participants').set('Authorization', `Bearer ${organizerToken}`);
    expect(participants.status).toBe(200);
    expect(participants.body.data.registrations.length).toBeGreaterThan(0);
    expect(participants.body.data.registrations[0]).toHaveProperty('ticketCategoryName');

    const filtered = await request(app).get(`/api/organizer/participants?eventId=${venueEvent.id}&paymentStatus=PENDING`)
      .set('Authorization', `Bearer ${organizerToken}`);
    expect(filtered.status).toBe(200);

    const csv = await request(app).get('/api/organizer/participants/export').set('Authorization', `Bearer ${organizerToken}`);
    expect(csv.status).toBe(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.text).toContain('Registration ID');

    const payments = await request(app).get('/api/organizer/payments').set('Authorization', `Bearer ${organizerToken}`);
    expect(payments.status).toBe(200);

    const denied = await request(app).get('/api/organizer/participants').set('Authorization', `Bearer ${otherOrganizerToken}`);
    expect(denied.status).toBe(200);
    expect(denied.body.data.registrations).toHaveLength(0);
  });

  it('confirms a venue-paid reservation only for the owning organizer', async () => {
    const registered = await request(app).post('/api/participant/registrations')
      .set('Authorization', `Bearer ${participantToken}`)
      .send({ eventId: venueEvent.id, quantity: 2 });
    expect(registered.status).toBe(201);
    const registrationId = registered.body.data.registration.id;
    expect(registered.body.data.registration.paymentMethod).toBe('AT_VENUE');
    expect(registered.body.data.registration.paymentStatus).toBe('PENDING');

    const denied = await request(app).post(`/api/organizer/participants/${registrationId}/payments/collect`)
      .set('Authorization', `Bearer ${otherOrganizerToken}`);
    expect(denied.status).toBe(404);

    const collected = await request(app).post(`/api/organizer/participants/${registrationId}/payments/collect`)
      .set('Authorization', `Bearer ${organizerToken}`);
    expect(collected.status).toBe(200);
    expect(collected.body.data.registration.paymentStatus).toBe('PAID');

    const stored = await prisma.registration.findUnique({ where: { id: registrationId } });
    expect(stored.paymentStatus).toBe('PAID');
    expect(stored.confirmedAt).not.toBeNull();

    const duplicate = await request(app).post(`/api/organizer/participants/${registrationId}/payments/collect`)
      .set('Authorization', `Bearer ${organizerToken}`);
    expect(duplicate.status).toBe(409);
  });

  it('downloads a participant-owned confirmation PDF', async () => {
    const registration = await prisma.registration.findFirst({
      where: { eventId: freeEvent.id, participantId: participant.id },
    });
    const response = await request(app).get(`/api/registrations/${registration.id}/confirmation/pdf`)
      .set('Authorization', `Bearer ${participantToken}`);
    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('application/pdf');

    const denied = await request(app).get(`/api/registrations/${registration.id}/confirmation/pdf`)
      .set('Authorization', `Bearer ${organizerToken}`);
    expect(denied.status).toBe(403);
  });
});
