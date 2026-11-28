require('dotenv').config();
const request = require('supertest');
const { PrismaClient } = require('@prisma/client');
const app = require('../src/app');
const prisma = new PrismaClient();
let admin, participant, other, adminToken, token, otherToken;
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
async function createUser(role, label) {
  const email = `${label}-${suffix}@example.test`;
  const response = await request(app).post('/api/auth/register').send({ name: label, email, password: 'StrongPass123!' });
  if (response.status !== 201) throw new Error(JSON.stringify(response.body));
  const user = response.body.data.user;
  if (role === 'ADMIN') await prisma.user.update({ where: { id: user.id }, data: { role: 'ADMIN' } });
  const login = await request(app).post('/api/auth/login').send({ email, password: 'StrongPass123!' });
  return { user: { ...user, role }, token: login.body.data.token, email };
}
async function makeEvent(capacity = 4, title = 'Test Event') {
  const response = await request(app).post('/api/events').set('Authorization', `Bearer ${adminToken}`).send({ title, description: 'An event created for integration testing.', eventDate: new Date(Date.now() + 86400000).toISOString(), location: 'Test location', capacity });
  expect(response.status).toBe(201);
  return response.body.data.event;
}
beforeAll(async () => {
  ({ user: admin, token: adminToken } = await createUser('ADMIN', 'Admin'));
  ({ user: participant, token } = await createUser('PARTICIPANT', 'Participant'));
  ({ user: other, token: otherToken } = await createUser('PARTICIPANT', 'Other'));
});
afterAll(async () => {
  if (!admin || !participant || !other) return prisma.$disconnect();
  const ids = [admin.id, participant.id, other.id];
  await prisma.registration.deleteMany({ where: { participantId: { in: ids } } });
  await prisma.event.deleteMany({ where: { organizerId: admin.id } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
  await prisma.$disconnect();
});
describe('authentication and organizer authorization', () => {
  it('registers participants, rejects duplicate emails, logs in, and rejects a wrong password', async () => {
    const email = `fresh-${suffix}@example.test`;
    expect((await request(app).post('/api/auth/register').send({ name: 'Fresh User', email, password: 'StrongPass123!' })).status).toBe(201);
    expect((await request(app).post('/api/auth/register').send({ name: 'Fresh User', email, password: 'StrongPass123!' })).status).toBe(409);
    expect((await request(app).post('/api/auth/login').send({ email, password: 'StrongPass123!' })).status).toBe(200);
    expect((await request(app).post('/api/auth/login').send({ email, password: 'incorrect' })).status).toBe(401);
    await prisma.user.delete({ where: { email } });
  });
  it('rejects unauthorized access and prevents participants using organizer routes', async () => {
    expect((await request(app).get('/api/registrations/my')).status).toBe(401);
    expect((await request(app).post('/api/events').set('Authorization', `Bearer ${token}`).send({})).status).toBe(403);
    expect((await request(app).get('/api/organizer/dashboard').set('Authorization', `Bearer ${token}`)).status).toBe(403);
    const event = await makeEvent();
    expect((await request(app).put(`/api/events/${event.id}`).set('Authorization', `Bearer ${token}`).send({ title: 'Changed' })).status).toBe(403);
    const dashboard = await request(app).get('/api/organizer/dashboard').set('Authorization', `Bearer ${adminToken}`);
    expect(dashboard.status).toBe(200);
    expect(typeof dashboard.body.data.totalAvailableSeats).toBe('number');
    expect(Array.isArray(dashboard.body.data.recentRegistrations)).toBe(true);
  });
  it('lets organizers create and update events and rejects a capacity below current attendance', async () => {
    const event = await makeEvent(3);
    const values = { title: 'Updated Event', description: 'An event created for integration testing.', eventDate: new Date(Date.now() + 86400000).toISOString(), location: 'Test location', capacity: 3 };
    expect((await request(app).put(`/api/events/${event.id}`).set('Authorization', `Bearer ${adminToken}`).send(values)).status).toBe(200);
    await request(app).post(`/api/registrations/${event.id}`).set('Authorization', `Bearer ${token}`);
    await request(app).post(`/api/registrations/${event.id}`).set('Authorization', `Bearer ${otherToken}`);
    expect((await request(app).put(`/api/events/${event.id}`).set('Authorization', `Bearer ${adminToken}`).send({ ...values, capacity: 1 })).status).toBe(400);
  });
  it('blocks deletion with active registrations and deletes the event after cancellation', async () => {
    const event = await makeEvent(1);
    const registration = await request(app).post(`/api/registrations/${event.id}`).set('Authorization', `Bearer ${token}`);
    expect((await request(app).delete(`/api/events/${event.id}`).set('Authorization', `Bearer ${adminToken}`)).status).toBe(409);
    await request(app).delete(`/api/registrations/${registration.body.data.registration.id}`).set('Authorization', `Bearer ${token}`);
    expect((await request(app).delete(`/api/events/${event.id}`).set('Authorization', `Bearer ${adminToken}`)).status).toBe(200);
  });
  it('filters upcoming events by availability, date, search, and page size', async () => {
    const event = await makeEvent(1, 'Availability Filter Scenario');
    const eventDay = new Date(event.eventDate).toISOString().slice(0, 10);
    const available = await request(app).get('/api/events').query({ availableOnly: 'true', q: 'Availability Filter Scenario', startDate: eventDay, endDate: eventDay, limit: 1 });
    expect(available.status).toBe(200);
    expect(available.body.data.events[0].id).toBe(event.id);
    expect(available.body.data.pagination.limit).toBe(1);
    await request(app).post(`/api/registrations/${event.id}`).set('Authorization', `Bearer ${token}`);
    const full = await request(app).get('/api/events').query({ availableOnly: 'true', q: 'Availability Filter Scenario' });
    expect(full.body.data.events.some((row) => row.id === event.id)).toBe(false);
    expect((await request(app).get('/api/events').query({ startDate: 'not-a-date' })).status).toBe(400);
  });
});
describe('registrations', () => {
  it('prevents duplicates and unauthorized cancellation, frees seats, and safely reactivates a cancelled registration', async () => {
    const event = await makeEvent(1);
    const first = await request(app).post(`/api/registrations/${event.id}`).set('Authorization', `Bearer ${token}`);
    expect(first.status).toBe(201);
    expect((await request(app).post(`/api/registrations/${event.id}`).set('Authorization', `Bearer ${token}`)).status).toBe(409);
    expect((await request(app).delete(`/api/registrations/${first.body.data.registration.id}`).set('Authorization', `Bearer ${otherToken}`)).status).toBe(404);
    expect((await request(app).delete(`/api/registrations/${first.body.data.registration.id}`).set('Authorization', `Bearer ${token}`)).status).toBe(200);
    const otherRegistration = await request(app).post(`/api/registrations/${event.id}`).set('Authorization', `Bearer ${otherToken}`);
    expect(otherRegistration.status).toBe(201);
    expect((await request(app).post(`/api/registrations/${event.id}`).set('Authorization', `Bearer ${token}`)).status).toBe(409);
    await request(app).delete(`/api/registrations/${otherRegistration.body.data.registration.id}`).set('Authorization', `Bearer ${otherToken}`);
    const reactivated = await request(app).post(`/api/registrations/${event.id}`).set('Authorization', `Bearer ${token}`);
    expect(reactivated.status).toBe(201);
    expect(reactivated.body.data.registration.id).toBe(first.body.data.registration.id);
  });
  it('serializes concurrent requests so capacity one has exactly one active registration', async () => {
    const event = await makeEvent(1);
    const results = await Promise.all([
      request(app).post(`/api/registrations/${event.id}`).set('Authorization', `Bearer ${token}`),
      request(app).post(`/api/registrations/${event.id}`).set('Authorization', `Bearer ${otherToken}`),
    ]);
    expect(results.map((response) => response.status).sort()).toEqual([201, 409]);
    expect(await prisma.registration.count({ where: { eventId: event.id, status: 'REGISTERED' } })).toBe(1);
  });
});
