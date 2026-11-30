require('../src/config/env');
const request = require('supertest');
const app = require('../src/app');
const { prisma } = require('../src/config/prisma');

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const createdUserIds = [];
let organizer, participant, other, organizerToken, token, otherToken;

async function createUser(role, label) {
  const email = `${label.toLowerCase().replace(/[^a-z0-9]+/g, '')}-${suffix}@example.test`;
  const created = await request(app).post('/api/auth/register').send({ name: label, email, password: 'StrongPass123!' });
  expect(created.status).toBe(201);
  const user = created.body.data.user;
  createdUserIds.push(user.id);
  await prisma.user.update({ where: { id: user.id }, data: { role, mobile: '9876543210' } });
  const login = await request(app).post('/api/auth/login').send({ email, password: 'StrongPass123!' });
  return { user, token: login.body.data.token, email };
}

async function makeEvent(title, capacity = 6) {
  const startsAt = Date.now() + 3 * 86_400_000;
  const response = await request(app).post('/api/events').set('Authorization', `Bearer ${organizerToken}`).send({
    title,
    description: 'Direct registration integration event.',
    eventDate: new Date(startsAt).toISOString(),
    endAt: new Date(startsAt + 3_600_000).toISOString(),
    registrationDeadline: new Date(startsAt - 3_600_000).toISOString(),
    location: 'Test city',
    capacity,
  });
  expect(response.status).toBe(201);
  return response.body.data.event;
}

function register(eventId, accessToken, body = {}) {
  const call = request(app).post(`/api/registrations/${eventId}`);
  if (accessToken) call.set('Authorization', `Bearer ${accessToken}`);
  return call.send({
    firstName: 'Direct',
    lastName: 'Tester',
    email: participant.email,
    mobile: '9876543210',
    ...body,
  });
}

async function availability(eventId) {
  const response = await request(app).get(`/api/events/${eventId}/availability`);
  expect(response.status).toBe(200);
  return response.body.data.availability;
}

beforeAll(async () => {
  ({ user: organizer, token: organizerToken } = await createUser('ORGANIZER', 'Direct Organizer'));
  ({ user: participant, token } = await createUser('PARTICIPANT', 'Direct Participant'));
  ({ user: other, token: otherToken } = await createUser('PARTICIPANT', 'Second Participant'));
});

afterAll(async () => {
  if (!createdUserIds.length) return prisma.$disconnect();
  await prisma.registration.deleteMany({ where: { participantId: { in: createdUserIds } } });
  await prisma.activityLog.deleteMany({ where: { adminId: { in: createdUserIds } } });
  await prisma.event.deleteMany({ where: { organizerId: organizer.id } });
  await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
  await prisma.$disconnect();
});

describe('direct registration workflow', () => {
  it('requires authentication and exposes accurate availability', async () => {
    const event = await makeEvent('Availability scenario');
    expect((await register(event.id, null)).status).toBe(401);
    await expect(availability(event.id)).resolves.toMatchObject({
      eventId: event.id,
      registrationOpen: true,
      registeredSeats: 0,
      availableSeats: 6,
      payment: { mode: 'FREE', requiresCheckout: false, payAtVenue: false },
    });
  });

  it('confirms free registrations, issues tickets, and lists them for the owner', async () => {
    const event = await makeEvent('Free direct scenario');
    const response = await register(event.id, token);
    expect(response.status).toBe(201);
    expect(response.body.data.registration).toMatchObject({
      status: 'REGISTERED',
      paymentStatus: 'NOT_REQUIRED',
      paymentMethod: 'FREE',
      quantity: 1,
      totalAmount: '0',
    });

    const mine = await request(app).get('/api/registrations/my').set('Authorization', `Bearer ${token}`);
    expect(mine.status).toBe(200);
    expect(mine.body.data.registrations.some((row) => row.id === response.body.data.registration.id)).toBe(true);

    const detail = await request(app).get(`/api/registrations/${response.body.data.registration.id}`).set('Authorization', `Bearer ${token}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.tickets).toHaveLength(1);

    const tickets = await request(app).get('/api/payments/tickets').set('Authorization', `Bearer ${token}`);
    expect(tickets.status).toBe(200);
    expect(tickets.body.data.tickets.some((row) => row.registrationId === response.body.data.registration.id)).toBe(true);

    const fresh = await availability(event.id);
    expect(fresh).toMatchObject({ registeredSeats: 1, availableSeats: 5 });
  });

  it('reserves multiple pay-at-venue seats with a server-calculated pending amount', async () => {
    const event = await makeEvent('Venue payment scenario');
    await prisma.event.update({ where: { id: event.id }, data: { collectMoney: true, amountPerPerson: 250.5 } });
    const snapshot = await availability(event.id);
    expect(snapshot.payment).toMatchObject({ mode: 'AT_VENUE', requiresCheckout: false, payAtVenue: true, amountPerPerson: 250.5 });

    const response = await register(event.id, token, { quantity: 3 });
    expect(response.status).toBe(201);
    expect(response.body.data.registration).toMatchObject({
      status: 'REGISTERED',
      paymentStatus: 'PENDING',
      paymentMethod: 'AT_VENUE',
      quantity: 3,
    });
    expect(Number(response.body.data.registration.totalAmount)).toBe(751.5);
    expect(await prisma.digitalTicket.count({ where: { registrationId: response.body.data.registration.id } })).toBe(3);

    const fresh = await availability(event.id);
    expect(fresh).toMatchObject({ registeredSeats: 3, availableSeats: 3 });
  });

  it('rejects invalid quantities and duplicate registrations', async () => {
    const event = await makeEvent('Validation scenario');
    expect((await register(event.id, token, { quantity: 0 })).status).toBe(400);
    expect((await register(event.id, token, { quantity: 51 })).status).toBe(400);
    expect((await register(event.id, token)).status).toBe(201);
    expect((await register(event.id, token)).status).toBe(409);
  });

  it('sends online-ticket events to checkout instead of direct registration', async () => {
    const event = await makeEvent('Online ticket scenario');
    const created = await request(app).post(`/api/tickets/organizer/events/${event.id}`)
      .set('Authorization', `Bearer ${organizerToken}`)
      .send({ name: 'Online entry', code: `ONL${suffix.slice(0, 5).toUpperCase()}`, kind: 'FREE', price: 0, quantity: 100, status: 'ACTIVE' });
    expect(created.status).toBe(201);
    const snapshot = await availability(event.id);
    expect(snapshot.payment).toMatchObject({ mode: 'ONLINE', requiresCheckout: true, hasOnlineTickets: true });
    expect((await register(event.id, token)).status).toBe(409);
  });

  it('blocks registration when the event is full, expired, or cancelled', async () => {
    const full = await makeEvent('Full scenario', 1);
    expect((await register(full.id, token)).status).toBe(201);
    expect((await register(full.id, otherToken)).status).toBe(409);

    const expired = await makeEvent('Expired scenario');
    await prisma.event.update({ where: { id: expired.id }, data: { registrationDeadline: new Date(Date.now() - 60_000) } });
    expect((await register(expired.id, token)).status).toBe(400);

    const cancelled = await makeEvent('Cancelled scenario');
    await prisma.event.update({ where: { id: cancelled.id }, data: { status: 'CANCELLED' } });
    const snapshot = await availability(cancelled.id);
    expect(snapshot.registrationOpen).toBe(false);
    expect((await register(cancelled.id, token)).status).toBe(409);
  });

  it('admits exactly one participant when two requests race for the final seat', async () => {
    const event = await makeEvent('Concurrent final seat scenario', 1);
    const [first, second] = await Promise.all([
      register(event.id, token),
      request(app).post(`/api/registrations/${event.id}`)
        .set('Authorization', `Bearer ${otherToken}`)
        .send({ firstName: 'Concurrent', lastName: 'Tester', email: other.email, mobile: '9876543210' }),
    ]);
    expect([first.status, second.status].sort()).toEqual([201, 409]);
    expect(await prisma.registration.count({ where: { eventId: event.id, status: 'REGISTERED' } })).toBe(1);
    expect((await availability(event.id)).registeredSeats).toBe(1);
  });
});
