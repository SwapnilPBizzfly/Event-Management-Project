'use strict';

require('../src/config/env');
const request = require('supertest');
const app = require('../src/app');
const { prisma } = require('../src/config/prisma');

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const DAY = 86400000;
const now = new Date();
const dateOnly = (value) => value.toISOString().slice(0, 10);

let organizer, otherOrganizer, emptyOrganizer, participant, pendingParticipant, cancelledParticipant;
let organizerToken, otherToken, emptyToken, participantToken;
let upcoming, running, ended, cancelledEvent, otherEvent;

async function createUser(role, label) {
  const email = `dash-${label}-${suffix}@example.test`;
  const registered = await request(app).post('/api/auth/register')
    .send({ name: label, email, password: 'StrongPass123!' });
  if (registered.status !== 201) throw new Error(JSON.stringify(registered.body));
  await prisma.user.update({ where: { id: registered.body.data.user.id }, data: { role } });
  const login = await request(app).post('/api/auth/login').send({ email, password: 'StrongPass123!' });
  if (login.status !== 200) throw new Error(JSON.stringify(login.body));
  return { user: { ...registered.body.data.user, role }, token: login.body.data.token };
}

function createEvent(organizerId, title, overrides = {}) {
  return prisma.event.create({ data: {
    title,
    description: `${title} description`,
    eventDate: new Date(now.getTime() + 7 * DAY),
    location: 'Test Hall',
    venueName: 'Test Hall',
    city: 'Pune',
    capacity: 10,
    organizerId,
    ...overrides,
  } });
}

function createRegistration(eventId, participantId, overrides = {}) {
  return prisma.registration.create({ data: {
    eventId,
    participantId,
    status: 'REGISTERED',
    paymentStatus: 'NOT_REQUIRED',
    registeredAt: now,
    ...overrides,
  } });
}

function dashboard(token, query = '') {
  return request(app).get(`/api/organizer/dashboard${query}`).set('Authorization', `Bearer ${token}`);
}

beforeAll(async () => {
  ({ user: organizer, token: organizerToken } = await createUser('ORGANIZER', 'Owner'));
  ({ user: otherOrganizer, token: otherToken } = await createUser('ORGANIZER', 'Other'));
  ({ user: emptyOrganizer, token: emptyToken } = await createUser('ORGANIZER', 'Empty'));
  ({ user: participant, token: participantToken } = await createUser('PARTICIPANT', 'Paid'));
  ({ user: pendingParticipant } = await createUser('PARTICIPANT', 'Pending'));
  ({ user: cancelledParticipant } = await createUser('PARTICIPANT', 'Cancelled'));

  upcoming = await createEvent(organizer.id, 'Dashboard Upcoming Workshop', {
    eventDate: new Date(now.getTime() + 7 * DAY),
    endAt: new Date(now.getTime() + 7 * DAY + 2 * 3600000),
  });
  running = await createEvent(organizer.id, 'Dashboard Running Meetup', {
    eventDate: new Date(now.getTime() - 3600000),
    endAt: new Date(now.getTime() + 3600000),
  });
  ended = await createEvent(organizer.id, 'Dashboard Ended Seminar', {
    eventDate: new Date(now.getTime() - 3 * DAY),
    endAt: new Date(now.getTime() - 2 * DAY),
  });
  cancelledEvent = await createEvent(organizer.id, 'Dashboard Cancelled Event', {
    eventDate: new Date(now.getTime() + 5 * DAY),
    status: 'CANCELLED',
  });
  otherEvent = await createEvent(otherOrganizer.id, 'Other organizer secret event');

  // A multi-seat paid registration must count as one participant record while
  // still consuming two capacity seats.
  await createRegistration(upcoming.id, participant.id, { paymentStatus: 'PAID', quantity: 2 });
  await createRegistration(upcoming.id, pendingParticipant.id, { paymentStatus: 'PENDING' });
  await createRegistration(running.id, participant.id);
  await createRegistration(running.id, pendingParticipant.id, { paymentStatus: 'REFUNDED' });
  await createRegistration(running.id, cancelledParticipant.id, { status: 'CANCELLED' });
  await createRegistration(ended.id, pendingParticipant.id, { paymentStatus: 'PAID' });
  await createRegistration(otherEvent.id, participant.id, { paymentStatus: 'PAID' });

  await prisma.feedback.create({ data: { eventId: upcoming.id, userId: participant.id, content: 'Great workshop', rating: 5 } });
  await prisma.feedback.create({ data: { eventId: ended.id, userId: pendingParticipant.id, content: 'Useful session', rating: 4 } });
  await prisma.feedback.create({ data: { eventId: otherEvent.id, userId: participant.id, content: 'Private feedback', rating: 3 } });

  await prisma.activityLog.create({ data: {
    adminId: organizer.id, actorId: organizer.id, actorRole: 'ORGANIZER', eventId: upcoming.id,
    action: 'EVENT_PUBLISHED', activityType: 'EVENT_PUBLISHED', description: 'Published the workshop.',
  } });
  await prisma.activityLog.create({ data: {
    adminId: organizer.id, actorId: participant.id, actorRole: 'PARTICIPANT', eventId: running.id,
    action: 'REGISTRATION_CONFIRMED', activityType: 'REGISTRATION_CONFIRMED', description: 'Confirmed a seat.',
  } });
  // Logs attached to an owned event count even when another user is the actor.
  await prisma.activityLog.create({ data: {
    adminId: otherOrganizer.id, actorId: otherOrganizer.id, actorRole: 'ORGANIZER', eventId: ended.id,
    action: 'EVENT_UPDATED', activityType: 'EVENT_UPDATED', description: 'Updated the seminar.',
  } });
});

afterAll(async () => {
  const organizerIds = [organizer?.id, otherOrganizer?.id, emptyOrganizer?.id].filter(Boolean);
  const participantIds = [participant?.id, pendingParticipant?.id, cancelledParticipant?.id].filter(Boolean);
  if (organizerIds.length) {
    await prisma.activityLog.deleteMany({ where: { OR: [{ adminId: { in: [...organizerIds, ...participantIds] } }, { event: { organizerId: { in: organizerIds } } }] } });
    await prisma.feedback.deleteMany({ where: { event: { organizerId: { in: organizerIds } } } });
    await prisma.registration.deleteMany({ where: { participantId: { in: participantIds } } });
    await prisma.event.deleteMany({ where: { organizerId: { in: organizerIds } } });
  }
  await prisma.user.deleteMany({ where: { id: { in: [...organizerIds, ...participantIds] } } });
  await prisma.$disconnect();
});

describe('GET /api/organizer/dashboard', () => {
  it('requires an authenticated organizer', async () => {
    expect((await request(app).get('/api/organizer/dashboard')).status).toBe(401);
    expect((await dashboard(participantToken)).status).toBe(403);
  });

  it('returns real, organizer-scoped statistics and lists', async () => {
    const response = await dashboard(organizerToken);
    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    const data = response.body.data;

    expect(data).toMatchObject({
      totalEvents: 4,
      upcomingEvents: 1,
      runningEvents: 1,
      endedEvents: 1,
      cancelledEvents: 1,
      totalRegistrations: 4,
      totalParticipants: 2,
      successfulRegistrations: 3,
      pendingRegistrations: 1,
      cancelledRegistrations: 1,
      totalAvailableSeats: 7,
      feedbackCount: 2,
    });
    expect(data.activityCount).toBeGreaterThanOrEqual(3);
    expect(data.events).toHaveLength(4);
    expect(data.events.find((event) => event.id === upcoming.id)).toMatchObject({
      derivedStatus: 'UPCOMING', registrationCount: 3, availableSeats: 7,
    });
    expect(data.events.find((event) => event.id === running.id).derivedStatus).toBe('RUNNING');
    expect(data.events.find((event) => event.id === ended.id).derivedStatus).toBe('ENDED');
    expect(data.events.find((event) => event.id === cancelledEvent.id).derivedStatus).toBe('CANCELLED');
    expect(data.analytics.statusBreakdown).toEqual({ UPCOMING: 1, RUNNING: 1, ENDED: 1, CANCELLED: 1 });
    expect(data.upcomingSchedule.map((event) => event.id)).toEqual([upcoming.id]);
    expect(data.recentRegistrations).toHaveLength(6);
    expect(data.recentRegistrations.some((row) => row.event.title === 'Other organizer secret event')).toBe(false);
    expect(data.activities.some((row) => row.description === 'Updated the seminar.')).toBe(true);
  });

  it('does not leak another organizer\'s events, registrations, feedback or participants', async () => {
    const response = await dashboard(otherToken);
    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      totalEvents: 1,
      upcomingEvents: 1,
      totalRegistrations: 1,
      totalParticipants: 1,
      successfulRegistrations: 1,
      pendingRegistrations: 0,
      cancelledRegistrations: 0,
      feedbackCount: 1,
    });
    expect(response.body.data.events.map((event) => event.id)).toEqual([otherEvent.id]);
  });

  it('returns an empty but valid dashboard for a new organizer', async () => {
    const response = await dashboard(emptyToken);
    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      totalEvents: 0,
      upcomingEvents: 0,
      runningEvents: 0,
      endedEvents: 0,
      totalRegistrations: 0,
      totalParticipants: 0,
      successfulRegistrations: 0,
      pendingRegistrations: 0,
      cancelledRegistrations: 0,
      feedbackCount: 0,
      activityCount: 0,
    });
    expect(response.body.data.events).toEqual([]);
    expect(response.body.data.recentRegistrations).toEqual([]);
  });

  it('applies optional date filters and reports the resolved range', async () => {
    const from = dateOnly(new Date(now.getTime() + 6 * DAY));
    const to = dateOnly(new Date(now.getTime() + 8 * DAY));
    const response = await dashboard(organizerToken, `?startDate=${from}&endDate=${to}`);
    expect(response.status).toBe(200);
    expect(response.body.data.totalEvents).toBe(1);
    expect(response.body.data.totalRegistrations).toBe(0);
    expect(response.body.data.range).toEqual({
      startDate: new Date(`${from}T00:00:00.000Z`).toISOString(),
      // The end date is exclusive so the entire selected calendar day is included.
      endDate: new Date(new Date(`${to}T00:00:00.000Z`).getTime() + DAY).toISOString(),
    });
  });

  it('validates the date range instead of failing inside a database query', async () => {
    const invalid = await dashboard(organizerToken, '?startDate=not-a-date');
    expect(invalid.status).toBe(400);
    expect(invalid.body.success).toBe(false);
    expect(invalid.body.message).toContain('Start date');

    const reversed = await dashboard(organizerToken, '?startDate=2026-12-31&endDate=2026-12-01');
    expect(reversed.status).toBe(400);
    expect(reversed.body.message).toContain('Start date must be before end date.');
  });
});
