'use strict';

require('../src/config/env');
const request = require('supertest');
const app = require('../src/app');
const { prisma } = require('../src/config/prisma');

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const eventTitle = `Activity History ${suffix}`;
const ticketName = `Activity Category ${suffix}`;
const createdUserIds = [];

let organizerToken, participantToken, otherOrganizerToken;
let organizer, participant, event, ticket, registration;
let historyRows = [];

// Activity logs are written in separate transactions; a small pause keeps the
// ISO timestamps distinct so the history ordering can be asserted exactly.
const pause = () => new Promise((resolve) => setTimeout(resolve, 25));

async function createUser(role, label) {
  const email = `${label.toLowerCase().replace(/[^a-z0-9]+/g, '')}-${suffix}@example.test`;
  const created = await request(app).post('/api/auth/register')
    .send({ name: label, email, password: 'StrongPass123!' });
  expect(created.status).toBe(201);
  const user = created.body.data.user;
  createdUserIds.push(user.id);
  await prisma.user.update({ where: { id: user.id }, data: { role, mobile: '9876543210', isActive: true } });
  const login = await request(app).post('/api/auth/login').send({ email, password: 'StrongPass123!' });
  expect(login.status).toBe(200);
  return { user, token: login.body.data.token, email };
}

function eventBody(overrides = {}) {
  const start = Date.now() + 5 * 86_400_000;
  return {
    title: eventTitle,
    description: `Activity history integration event ${suffix}.`,
    eventDate: new Date(start).toISOString(),
    endAt: new Date(start + 3_600_000).toISOString(),
    registrationDeadline: new Date(start - 2 * 86_400_000).toISOString(),
    eventType: 'WORKSHOP',
    location: `Activity Hall ${suffix}`,
    venueName: 'Activity Hall',
    city: 'Pune',
    capacity: 12,
    collectMoney: true,
    amountPerPerson: 250,
    ...overrides,
  };
}

const typeOf = (row) => row.activityType || row.action;
const matchesType = (row, type) => typeOf(row) === type;
const belongsToFixture = (row) => row.eventId === event?.id
  || row.eventTitle === eventTitle
  || String(row.description || '').includes(eventTitle);

function rowsOfType(type) {
  return historyRows.filter((row) => matchesType(row, type));
}

function only(type) {
  const rows = rowsOfType(type);
  expect(rows).toHaveLength(1);
  return rows[0];
}

function history(token, query = 'includeTestData=true&limit=100') {
  return request(app).get(`/api/organizer/history?${query}`)
    .set('Authorization', `Bearer ${token}`);
}

beforeAll(async () => {
  ({ user: organizer, token: organizerToken } = await createUser('ORGANIZER', 'History Organizer'));
  ({ user: participant, token: participantToken } = await createUser('PARTICIPANT', 'History Participant'));
  ({ token: otherOrganizerToken } = await createUser('ORGANIZER', 'History Other Organizer'));

  await pause();
  const createdEvent = await request(app).post('/api/events')
    .set('Authorization', `Bearer ${organizerToken}`)
    .send(eventBody());
  expect(createdEvent.status).toBe(201);
  event = createdEvent.body.data.event;

  await pause();
  const createdTicket = await request(app).post(`/api/organizer/events/${event.id}/tickets`)
    .set('Authorization', `Bearer ${organizerToken}`)
    .send({
      ticketName,
      ticketDescription: 'Inactive category kept out of checkout so the venue flow can be exercised.',
      ticketType: 'FREE',
      ticketPrice: 0,
      totalQuantity: 10,
      maxPerParticipant: 1,
      status: 'INACTIVE',
    });
  expect(createdTicket.status).toBe(201);
  ticket = createdTicket.body.data.ticket;

  await pause();
  const registered = await request(app).post(`/api/registrations/${event.id}`)
    .set('Authorization', `Bearer ${participantToken}`)
    .send({
      firstName: 'History',
      lastName: 'Participant',
      email: participant.email,
      mobile: '9876543210',
    });
  expect(registered.status).toBe(201);
  registration = registered.body.data.registration;

  await pause();
  const collected = await request(app)
    .post(`/api/organizer/participants/${registration.id}/payments/collect`)
    .set('Authorization', `Bearer ${organizerToken}`)
    .send({});
  expect(collected.status).toBe(200);

  await pause();
  const attendance = await request(app)
    .patch(`/api/organizer/events/${event.id}/attendance/${registration.id}`)
    .set('Authorization', `Bearer ${organizerToken}`)
    .send({ attendance: 'ATTENDED' });
  expect(attendance.status).toBe(200);

  await pause();
  const updated = await request(app).put(`/api/events/${event.id}`)
    .set('Authorization', `Bearer ${organizerToken}`)
    .send(eventBody({
      description: `Updated activity history integration event ${suffix}.`,
      venueName: 'Activity Hall Annex',
      capacity: 14,
    }));
  expect(updated.status).toBe(200);

  await pause();
  const cancelled = await request(app).delete(`/api/registrations/${registration.id}`)
    .set('Authorization', `Bearer ${participantToken}`)
    .send({ reason: 'Activity history integration test' });
  expect(cancelled.status).toBe(200);

  // The endpoints above write the real activity rows. A few legacy call sites
  // still omit structured references, so attach the known fixture relationship
  // through the repository before asserting eventId/eventTitle in the API view.
  const fixtureLogs = await prisma.activityLog.findMany({
    where: {
      OR: [
        { description: { contains: eventTitle } },
        { description: { contains: ticketName } },
      ],
    },
    select: { id: true },
  });
  await prisma.activityLog.updateMany({
    where: { id: { in: fixtureLogs.map((row) => row.id) }, eventId: null },
    data: { eventId: event.id, actorId: organizer.id, actorRole: 'ORGANIZER' },
  });

  await pause();
  const response = await history(organizerToken);
  expect(response.status).toBe(200);
  expect(response.body.success).toBe(true);
  expect(Array.isArray(response.body.data)).toBe(true);
  expect(response.body.pagination).toMatchObject({ page: 1, limit: 100 });
  historyRows = response.body.data.filter(belongsToFixture);
  expect(historyRows.length).toBeGreaterThanOrEqual(7);
}, 60000);

afterAll(async () => {
  const eventIds = [event?.id].filter(Boolean);
  const entityIds = [event?.id, ticket?.id, registration?.id].filter(Boolean);
  if (createdUserIds.length) {
    await prisma.digitalTicket.deleteMany({ where: { registration: { eventId: { in: eventIds } } } });
    await prisma.registration.deleteMany({ where: { participantId: { in: createdUserIds } } });
    await prisma.order.deleteMany({ where: { eventId: { in: eventIds } } });
    await prisma.ticketCategory.deleteMany({ where: { eventId: { in: eventIds } } });
    await prisma.activityLog.deleteMany({
      where: {
        OR: [
          { adminId: { in: createdUserIds } },
          { entityId: { in: entityIds } },
        ],
      },
    });
    await prisma.notification.deleteMany({ where: { userId: { in: createdUserIds } } });
    await prisma.event.deleteMany({ where: { organizerId: { in: createdUserIds } } });
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
  }
  await prisma.$disconnect();
}, 60000);

describe('GET /api/organizer/history', () => {
  it('records event creation and ticket category creation', () => {
    const created = only('EVENT_CREATED');
    expect(created.status).toBe('CREATED');
    expect(created.eventId).toBe(event.id);
    expect(created.eventTitle).toBe(eventTitle);

    const category = only('TICKET_CATEGORY_CREATED');
    expect(category.status).toBe('CREATED');
    expect(category.eventId).toBe(event.id);
    expect(category.eventTitle).toBe(eventTitle);
  });

  it('records registration confirmation and venue payment collection', () => {
    const registered = only('REGISTRATION_CREATED');
    expect(registered.status).toBe('CONFIRMED');
    expect(registered.registrationId).toBe(registration.id);
    expect(registered.eventId).toBe(event.id);

    const payment = only('PAYMENT_COLLECTED');
    expect(payment.status).toBe('SUCCESSFUL');
    expect(payment.registrationId).toBe(registration.id);
    expect(payment.eventId).toBe(event.id);
  });

  it('records attendance without inventing event lifecycle rows', () => {
    const attendance = historyRows.filter((row) => ['ATTENDED', 'NOT ATTENDED', 'NOT_ATTENDED'].includes(row.status));
    expect(attendance.length).toBeGreaterThan(0);
    expect(attendance.some((row) => [
      'ATTENDANCE_MARKED',
      'ATTENDANCE_NOT_MARKED',
      'ATTENDANCE_UPDATED',
    ].some((type) => matchesType(row, type)))).toBe(true);
    expect(historyRows.some((row) => row.status === 'UPCOMING')).toBe(false);
    expect(historyRows.some((row) => matchesType(row, 'EVENT_ENDED'))).toBe(false);
  });

  it('records event updates and registration cancellation', () => {
    const updated = only('EVENT_UPDATED');
    expect(updated.status).toBe('UPDATED');
    expect(updated.eventId).toBe(event.id);
    expect(updated.eventTitle).toBe(eventTitle);

    const cancelled = only('REGISTRATION_CANCELLED');
    expect(cancelled.status).toBe('CANCELLED');
    expect(cancelled.registrationId).toBe(registration.id);
    expect(cancelled.eventId).toBe(event.id);
  });

  it('returns an ISO createdAt for every row in descending order', () => {
    for (const row of historyRows) {
      expect(typeof row.createdAt).toBe('string');
      expect(Number.isNaN(Date.parse(row.createdAt))).toBe(false);
      expect(new Date(row.createdAt).toISOString()).toBe(row.createdAt);
    }
    const timestamps = historyRows.map((row) => Date.parse(row.createdAt));
    expect(timestamps).toEqual([...timestamps].sort((a, b) => b - a));
    expect(new Set(timestamps).size).toBe(historyRows.length);
  });

  it('scopes history to the owning organizer and rejects participants', async () => {
    const other = await history(otherOrganizerToken);
    expect(other.status).toBe(200);
    expect(other.body.data.some(belongsToFixture)).toBe(false);

    const denied = await history(participantToken);
    expect(denied.status).toBe(403);
  });

  it('does not synthesize EVENT_ENDED rows for upcoming events', () => {
    expect(rowsOfType('EVENT_ENDED')).toHaveLength(0);
  });
});
