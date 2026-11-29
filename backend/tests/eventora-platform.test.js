require('../src/config/env');
const request = require('supertest');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const { prisma } = require('../src/config/prisma');
const { config } = require('../src/config/env');

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const password = 'StrongPass123!';
let passwordHash;
let organizer, otherOrganizer, participant, otherParticipant, outsider;
let organizerToken, otherOrganizerToken, participantToken, otherParticipantToken, outsiderToken;

function tokenFor(user) {
  return jwt.sign({ sub: user.id, pwd: user.password.slice(0, 16) }, config.jwtSecret, { expiresIn: '7d' });
}

async function createUser(label, role) {
  return prisma.user.create({
    data: {
      name: label,
      email: `${label.toLowerCase().replace(/\s+/g, '-')}-${suffix}@example.test`,
      password: passwordHash,
      role,
      isActive: true,
      mobile: '1234567890',
    },
  });
}

function eventBody(title, capacity) {
  const start = Date.now() + 7 * 86400000;
  return {
    title,
    description: 'A fully validated event used by the Eventora platform tests.',
    eventDate: new Date(start).toISOString(),
    endAt: new Date(start + 3600000).toISOString(),
    registrationDeadline: new Date(start - 3600000).toISOString(),
    location: 'Test venue',
    venueName: 'Main hall',
    city: 'Test city',
    capacity,
  };
}

async function createEvent(title, capacity, user = organizer, token = organizerToken) {
  const response = await request(app).post('/api/events').set('Authorization', `Bearer ${token}`).send(eventBody(title, capacity));
  expect(response.status).toBe(201);
  return response.body.data.event;
}

beforeAll(async () => {
  passwordHash = await bcrypt.hash(password, 10);
  organizer = await createUser('Platform Organizer', 'ORGANIZER');
  otherOrganizer = await createUser('Other Organizer', 'ORGANIZER');
  participant = await createUser('Platform Participant', 'PARTICIPANT');
  otherParticipant = await createUser('Platform Other', 'PARTICIPANT');
  outsider = await createUser('Platform Outsider', 'PARTICIPANT');
  organizerToken = tokenFor(organizer);
  otherOrganizerToken = tokenFor(otherOrganizer);
  participantToken = tokenFor(participant);
  otherParticipantToken = tokenFor(otherParticipant);
  outsiderToken = tokenFor(outsider);
});

afterAll(async () => {
  if (!organizer) return prisma.$disconnect();
  await prisma.event.deleteMany({ where: { organizerId: { in: [organizer.id, otherOrganizer.id] } } });
  await prisma.user.deleteMany({
    where: {
      OR: [
        { id: { in: [organizer.id, otherOrganizer.id, participant.id, otherParticipant.id, outsider.id] } },
        { email: { startsWith: `seat-${suffix}-` } },
      ],
    },
  });
  await prisma.$disconnect();
});

describe('Eventora organizer and participant workflows', () => {
  it('scopes every organizer mutation and attendee view to the owning organizer', async () => {
    const event = await createEvent(`Ownership ${suffix}`, 4);
    const registration = await request(app)
      .post(`/api/registrations/${event.id}`)
      .set('Authorization', `Bearer ${participantToken}`);
    expect(registration.status).toBe(201);

    const update = eventBody(`Ownership ${suffix}`, 4);
    expect((await request(app).put(`/api/events/${event.id}`).set('Authorization', `Bearer ${otherOrganizerToken}`).send(update)).status).toBe(404);
    expect((await request(app).patch(`/api/events/${event.id}/cancel`).set('Authorization', `Bearer ${otherOrganizerToken}`)).status).toBe(404);
    expect((await request(app).delete(`/api/events/${event.id}`).set('Authorization', `Bearer ${otherOrganizerToken}`)).status).toBe(404);
    expect((await request(app).get(`/api/events/${event.id}/registrations`).set('Authorization', `Bearer ${otherOrganizerToken}`)).status).toBe(404);

    const owned = await request(app).get('/api/organizer/events').set('Authorization', `Bearer ${organizerToken}`);
    const foreign = await request(app).get('/api/organizer/events').set('Authorization', `Bearer ${otherOrganizerToken}`);
    expect(owned.body.data.events.some((row) => row.id === event.id)).toBe(true);
    expect(foreign.body.data.events.some((row) => row.id === event.id)).toBe(false);

    const attendees = await request(app)
      .get(`/api/events/${event.id}/registrations`)
      .set('Authorization', `Bearer ${organizerToken}`);
    expect(attendees.status).toBe(200);
    expect(attendees.body.data.count).toBe(1);
    expect(attendees.body.data.registrations[0]).toMatchObject({
      status: 'REGISTERED',
      participant: { name: participant.name, email: participant.email },
    });
    expect(attendees.body.data.registrations[0].registeredAt).toBeTruthy();

    const dashboard = await request(app).get('/api/organizer/dashboard').set('Authorization', `Bearer ${organizerToken}`);
    expect(dashboard.status).toBe(200);
    expect(dashboard.body.data.totalRegistrations).toBeGreaterThanOrEqual(1);
    expect(dashboard.body.data.totalParticipants).toBeGreaterThanOrEqual(1);
    expect(dashboard.body.data.successfulRegistrations).toBeGreaterThanOrEqual(1);
    expect(Array.isArray(dashboard.body.data.activities)).toBe(true);
  });

  it('deletes an empty event but cancels an event that has registration history', async () => {
    const empty = await createEvent(`Empty ${suffix}`, 2);
    const deleted = await request(app).delete(`/api/events/${empty.id}`).set('Authorization', `Bearer ${organizerToken}`);
    expect(deleted.status).toBe(200);
    expect(deleted.body.data).toMatchObject({ deleted: true });
    expect(await prisma.event.findUnique({ where: { id: empty.id } })).toBeNull();

    const used = await createEvent(`History ${suffix}`, 2);
    const usedRegistration = await request(app).post(`/api/registrations/${used.id}`).set('Authorization', `Bearer ${participantToken}`);
    expect(usedRegistration.status).toBe(201);
    const cancelled = await request(app).delete(`/api/events/${used.id}`).set('Authorization', `Bearer ${organizerToken}`);
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.data).toMatchObject({ deleted: false });
    expect((await prisma.event.findUnique({ where: { id: used.id } })).status).toBe('CANCELLED');
  });

  it('drives the participant browse, registration, duplicate, capacity, and cancellation flow', async () => {
    const title = `Participant Flow ${suffix}`;
    const event = await createEvent(title, 2);

    const browse = await request(app).get('/api/events').query({ q: title, availableOnly: 'true' });
    expect(browse.status).toBe(200);
    const listed = browse.body.data.events.find((row) => row.id === event.id);
    expect(listed).toMatchObject({ capacity: 2, registrationCount: 0, availableCapacity: 2 });

    const detail = await request(app).get(`/api/events/${event.id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.event).toMatchObject({ availableCapacity: 2 });

    const first = await request(app).post(`/api/registrations/${event.id}`).set('Authorization', `Bearer ${participantToken}`);
    expect(first.status).toBe(201);
    expect((await request(app).post(`/api/registrations/${event.id}`).set('Authorization', `Bearer ${participantToken}`)).status).toBe(409);
    expect((await request(app).post(`/api/registrations/${event.id}`)).status).toBe(401);
    expect((await request(app).post(`/api/registrations/${event.id}`).set('Authorization', `Bearer ${organizerToken}`)).status).toBe(403);

    const second = await request(app).post(`/api/registrations/${event.id}`).set('Authorization', `Bearer ${otherParticipantToken}`);
    expect(second.status).toBe(201);
    expect((await request(app).post(`/api/registrations/${event.id}`).set('Authorization', `Bearer ${outsiderToken}`)).status).toBe(409);

    const mine = await request(app).get('/api/registrations/my').set('Authorization', `Bearer ${participantToken}`);
    expect(mine.status).toBe(200);
    expect(mine.body.data.registrations.some((row) => row.id === first.body.data.registration.id && row.status === 'REGISTERED')).toBe(true);

    expect((await request(app).delete(`/api/registrations/${second.body.data.registration.id}`).set('Authorization', `Bearer ${participantToken}`)).status).toBe(404);
    const cancelled = await request(app)
      .delete(`/api/registrations/${first.body.data.registration.id}`)
      .set('Authorization', `Bearer ${participantToken}`)
      .send({ cancellationReason: 'Plans changed' });
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.data.registration.status).toBe('CANCELLED');
    expect((await request(app).delete(`/api/registrations/${first.body.data.registration.id}`).set('Authorization', `Bearer ${participantToken}`)).status).toBe(409);

    const stored = await prisma.registration.findUnique({ where: { id: first.body.data.registration.id } });
    expect(stored).toMatchObject({ status: 'CANCELLED', cancellationReason: 'Plans changed' });
    expect(stored.cancelledAt).not.toBeNull();

    const afterCancel = await request(app).get(`/api/events/${event.id}`);
    expect(afterCancel.body.data.event).toMatchObject({ registrationCount: 1, availableCapacity: 1 });

    const reactivated = await request(app).post(`/api/registrations/${event.id}`).set('Authorization', `Bearer ${participantToken}`);
    expect(reactivated.status).toBe(201);
    expect(reactivated.body.data.registration.id).toBe(first.body.data.registration.id);
    expect((await prisma.registration.findUnique({ where: { id: stored.id } })).cancelledAt).toBeNull();
  });

  it('admits exactly one of two simultaneous registrations for the last seat', async () => {
    const title = `Concurrency ${suffix}`;
    const event = await createEvent(title, 100);
    const batch = Array.from({ length: 101 }, (_, index) => ({
      name: `Seat ${suffix} ${index}`,
      email: `seat-${suffix}-${index}@example.test`,
      password: passwordHash,
      role: 'PARTICIPANT',
      isActive: true,
      mobile: '1234567890',
    }));
    await prisma.user.createMany({ data: batch });
    const users = await prisma.user.findMany({ where: { email: { in: batch.map((row) => row.email) } } });
    await prisma.registration.createMany({
      data: users.slice(0, 99).map((user) => ({
        eventId: event.id,
        participantId: user.id,
        status: 'REGISTERED',
        paymentStatus: 'NOT_REQUIRED',
        firstName: 'Seat',
        lastName: 'Holder',
        emailSnapshot: user.email,
      })),
    });

    const results = await Promise.all([
      request(app).post(`/api/registrations/${event.id}`).set('Authorization', `Bearer ${tokenFor(users[99])}`),
      request(app).post(`/api/registrations/${event.id}`).set('Authorization', `Bearer ${tokenFor(users[100])}`),
    ]);
    expect(results.map((response) => response.status).sort()).toEqual([201, 409]);
    expect(await prisma.registration.count({ where: { eventId: event.id, status: 'REGISTERED' } })).toBe(100);
  });
});
