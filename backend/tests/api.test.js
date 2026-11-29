require('../src/config/env');
const request = require('supertest');
const app = require('../src/app');
const { sendDueEventReminders } = require('../src/jobs/eventReminders');
const notificationService = require('../src/services/notificationService');
const { prisma } = require('../src/config/prisma');
let admin, participant, other, adminToken, token, otherToken;
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
async function createUser(role, label) {
  const email = `${label}-${suffix}@example.test`;
  const response = await request(app).post('/api/auth/register').send({ name: label, email, password: 'StrongPass123!' });
  if (response.status !== 201) throw new Error(JSON.stringify(response.body));
  const user = response.body.data.user;
  await prisma.user.update({ where: { id: user.id }, data: { role: role === 'ORGANIZER' ? 'ORGANIZER' : 'PARTICIPANT', mobile: '1234567890' } });
  const login = await request(app).post('/api/auth/login').send({ email, password: 'StrongPass123!' });
  return { user: { ...user, role }, token: login.body.data.token, email };
}
async function makeEvent(capacity = 4, title = 'Test Event') {
  const startsAt = Date.now() + 172800000;
  const response = await request(app).post('/api/events').set('Authorization', `Bearer ${adminToken}`).send({ title, description: 'An event created for integration testing.', eventDate: new Date(startsAt).toISOString(), endAt: new Date(startsAt + 3600000).toISOString(), registrationDeadline: new Date(startsAt - 3600000).toISOString(), location: 'Test location', capacity });
  expect(response.status).toBe(201);
  return response.body.data.event;
}
beforeAll(async () => {
  ({ user: admin, token: adminToken } = await createUser('ORGANIZER', 'Organizer'));
  ({ user: participant, token } = await createUser('PARTICIPANT', 'Participant'));
  ({ user: other, token: otherToken } = await createUser('PARTICIPANT', 'Other'));
});
afterAll(async () => {
  if (!admin || !participant || !other) return prisma.$disconnect();
  const ids = [admin.id, participant.id, other.id];
  await prisma.registration.deleteMany({ where: { participantId: { in: ids } } });
  await prisma.event.deleteMany({ where: { organizerId: admin.id } });
  await prisma.activityLog.deleteMany({ where: { adminId: admin.id } });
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
    const startsAt = Date.now() + 172800000;
    const values = { title: 'Updated Event', description: 'An event created for integration testing.', eventDate: new Date(startsAt).toISOString(), endAt: new Date(startsAt + 3600000).toISOString(), registrationDeadline: new Date(startsAt - 3600000).toISOString(), location: 'Test location', capacity: 3 };
    expect((await request(app).put(`/api/events/${event.id}`).set('Authorization', `Bearer ${adminToken}`).send(values)).status).toBe(200);
    await request(app).post(`/api/registrations/${event.id}`).set('Authorization', `Bearer ${token}`);
    await request(app).post(`/api/registrations/${event.id}`).set('Authorization', `Bearer ${otherToken}`);
    expect((await request(app).put(`/api/events/${event.id}`).set('Authorization', `Bearer ${adminToken}`).send(values)).status).toBe(200);
    expect(await prisma.notification.count({ where: { userId: participant.id, eventId: event.id, type: 'EVENT_UPDATED' } })).toBe(1);
    expect((await request(app).put(`/api/events/${event.id}`).set('Authorization', `Bearer ${adminToken}`).send({ ...values, capacity: 1 })).status).toBe(400);
  });
  it('cancels an event without deleting its historical record', async () => {
    const event = await makeEvent(1);
    await request(app).post(`/api/registrations/${event.id}`).set('Authorization', `Bearer ${token}`);
    expect((await request(app).patch(`/api/events/${event.id}/cancel`).set('Authorization', `Bearer ${adminToken}`)).status).toBe(200);
    expect(await prisma.notification.count({ where: { userId: participant.id, eventId: event.id, type: 'EVENT_CANCELLED' } })).toBe(1);
    const retained = await request(app).get(`/api/events/${event.id}`).set('Authorization', `Bearer ${adminToken}`);
    expect(retained.status).toBe(200);
    expect((await request(app).get(`/api/events/${event.id}`)).status).toBe(404);
    expect(retained.body.data.event.status).toBe('CANCELLED');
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
    expect(await prisma.notification.count({ where: { userId: admin.id, eventId: event.id, type: 'REGISTRATION' } })).toBe(1);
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
  it('enforces the 24-hour cancellation cutoff and registration deadline on the server', async () => {
    const event = await makeEvent(2, 'Cancellation cutoff scenario');
    const start = new Date(Date.now() + 23 * 60 * 60 * 1000);
    await prisma.event.update({ where: { id: event.id }, data: { eventDate: start, endAt: new Date(start.getTime() + 3600000), registrationDeadline: new Date(Date.now() + 22 * 60 * 60 * 1000) } });
    const registration = await request(app).post(`/api/registrations/${event.id}`).set('Authorization', `Bearer ${token}`);
    expect(registration.status).toBe(201);
    expect((await request(app).delete(`/api/registrations/${registration.body.data.registration.id}`).set('Authorization', `Bearer ${token}`)).status).toBe(409);

    const expired = await makeEvent(2, 'Expired deadline scenario');
    await prisma.event.update({ where: { id: expired.id }, data: { registrationDeadline: new Date(Date.now() - 1000) } });
    expect((await request(app).post(`/api/registrations/${expired.id}`).set('Authorization', `Bearer ${otherToken}`)).status).toBe(400);
  });
});

describe('subscriptions and notifications', () => {
  it('notifies current subscribers of new events and stops alerts after unsubscribe', async () => {
    expect((await request(app).post('/api/subscriptions').set('Authorization', `Bearer ${token}`)).status).toBe(201);
    expect((await request(app).get('/api/subscriptions').set('Authorization', `Bearer ${token}`)).body.data.subscribed).toBe(true);
    const event = await makeEvent(3, 'Subscriber notification scenario');
    const received = await prisma.notification.findFirst({ where: { userId: participant.id, eventId: event.id, type: 'NEW_EVENT' } });
    expect(received).not.toBeNull();
    expect((await request(app).delete('/api/subscriptions').set('Authorization', `Bearer ${token}`)).body.data.subscribed).toBe(false);
    const following = await makeEvent(3, 'Unsubscribed notification scenario');
    expect(await prisma.notification.count({ where: { userId: participant.id, eventId: following.id, type: 'NEW_EVENT' } })).toBe(0);
  });
});

describe('role access boundary', () => {
  it('exposes only the two application roles and no platform administrator surface', async () => {
    expect((await request(app).get('/api/admin/dashboard/stats').set('Authorization', `Bearer ${adminToken}`)).status).toBe(404);
    expect((await request(app).get('/api/admin/dashboard/stats').set('Authorization', `Bearer ${token}`)).status).toBe(404);
    expect((await request(app).get('/api/events').set('Authorization', `Bearer ${token}`)).status).toBe(200);
    expect((await request(app).post('/api/events').set('Authorization', `Bearer ${token}`).send({})).status).toBe(403);
    const login = await request(app).post('/api/auth/login').send({ email: admin.email, password: 'StrongPass123!' });
    expect(login.body.data.user.role).toBe('ORGANIZER');
  });
});

describe('role-scoped search, settings, dashboard totals, and reminders', () => {
  it('searches organizer records while keeping another participant private', async () => {
    const event = await makeEvent(3, 'Global search privacy event');
    await request(app).post(`/api/registrations/${event.id}`).set('Authorization', `Bearer ${token}`);
    const organizerSearch = await request(app).get('/api/search').query({ q: participant.email }).set('Authorization', `Bearer ${adminToken}`);
    expect(organizerSearch.status).toBe(200);
    expect(organizerSearch.body.data.registrations.some((row) => row.emailSnapshot === participant.email)).toBe(true);
    const privateSearch = await request(app).get('/api/search').query({ q: participant.email }).set('Authorization', `Bearer ${otherToken}`);
    expect(privateSearch.status).toBe(200);
    expect(privateSearch.body.data.registrations).toHaveLength(0);
  });

  it('persists profile and appearance settings and reconciles organizer event totals', async () => {
    const saved = await request(app).put('/api/profile').set('Authorization', `Bearer ${token}`).send({ name: 'Participant Renamed', mobile: '5551234567' });
    expect(saved.status).toBe(200);
    expect((await request(app).get('/api/profile').set('Authorization', `Bearer ${token}`)).body.data.user.name).toBe('Participant Renamed');
    expect((await request(app).put('/api/settings/preferences').set('Authorization', `Bearer ${token}`).send({ theme: 'dark' })).body.data.theme).toBe('dark');
    expect((await request(app).get('/api/settings/preferences').set('Authorization', `Bearer ${token}`)).body.data.theme).toBe('dark');
    await request(app).put('/api/profile').set('Authorization', `Bearer ${token}`).send({ name: 'Participant', mobile: '1234567890' });
    await request(app).put('/api/settings/preferences').set('Authorization', `Bearer ${token}`).send({ theme: 'light' });

    const [dashboard, events] = await Promise.all([
      request(app).get('/api/organizer/dashboard').set('Authorization', `Bearer ${adminToken}`),
      request(app).get('/api/organizer/events').set('Authorization', `Bearer ${adminToken}`),
    ]);
    expect(dashboard.body.data.totalEvents).toBe(events.body.data.events.length);
    expect(dashboard.body.data.upcomingEvents).toBe(events.body.data.events.filter((row) => row.derivedStatus === 'UPCOMING').length);
    const { analytics } = dashboard.body.data;
    expect(Object.values(analytics.statusBreakdown).reduce((sum, value) => sum + value, 0)).toBe(dashboard.body.data.totalEvents);
    expect(analytics.monthlyRegistrations).toHaveLength(6);
    expect(analytics.monthlyRegistrations.every((month) => Number.isInteger(month.count))).toBe(true);
    expect(Array.isArray(analytics.topEvents)).toBe(true);
  });

  it('sends one reminder to each active attendee in the 24-hour window', async () => {
    const event = await makeEvent(2, 'Reminder worker event');
    const start = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await prisma.event.update({ where: { id: event.id }, data: { eventDate: start, endAt: new Date(start.getTime() + 3600000), registrationDeadline: new Date(start.getTime() - 3600000), reminderEnabled: true } });
    expect((await request(app).post(`/api/registrations/${event.id}`).set('Authorization', `Bearer ${token}`)).status).toBe(201);
    await sendDueEventReminders(new Date(start.getTime() - 24 * 60 * 60 * 1000));
    await sendDueEventReminders(new Date(start.getTime() - 24 * 60 * 60 * 1000));
    expect(await prisma.notification.count({ where: { userId: participant.id, eventId: event.id, type: 'EVENT_REMINDER' } })).toBe(1);
  });
});

describe('organizer attendance management', () => {
  it('stores attendance and returns counts reconciled to active registrations', async () => {
    const event = await makeEvent(4, 'Attendance reconciliation event');
    const registered = await request(app).post(`/api/registrations/${event.id}`).set('Authorization', `Bearer ${token}`);
    expect(registered.status).toBe(201);
    const registrationId = registered.body.data.registration.id;

    const update = await request(app).patch(`/api/organizer/events/${event.id}/attendance/${registrationId}`).set('Authorization', `Bearer ${adminToken}`).send({ attendance: 'ATTENDED' });
    expect(update.status).toBe(200);
    expect(update.body.data.registration.attendance).toBe('ATTENDED');

    const attendees = await request(app).get(`/api/events/${event.id}/registrations`).set('Authorization', `Bearer ${adminToken}`);
    expect(attendees.status).toBe(200);
    expect(attendees.body.data.attended).toBe(1);
    expect(attendees.body.data.notAttended).toBe(0);
    expect((await request(app).patch(`/api/organizer/events/${event.id}/attendance/${registrationId}`).set('Authorization', `Bearer ${token}`).send({ attendance: 'NOT_ATTENDED' })).status).toBe(403);
  });
});

describe('notification center APIs and triggers', () => {
  it('lists, filters, sorts and paginates notifications with live statistics', async () => {
    const event = await makeEvent(3, 'Notification center listing event');
    await request(app).post(`/api/registrations/${event.id}`).set('Authorization', `Bearer ${token}`);
    const listed = await request(app).get('/api/notifications').query({ q: 'registered', category: 'REGISTRATIONS', status: 'ALL', sort: 'newest', page: 1, limit: 3 }).set('Authorization', `Bearer ${adminToken}`);
    expect(listed.status).toBe(200);
    expect(Array.isArray(listed.body.data.notifications)).toBe(true);
    expect(listed.body.data.pagination.limit).toBe(3);
    expect(listed.body.data.stats.total).toBeGreaterThan(0);
    expect(typeof listed.body.data.stats.unread).toBe('number');
    expect(listed.body.data.notifications.every((row) => row.category === 'REGISTRATIONS')).toBe(true);
    expect(listed.body.data.notifications.every((row) => typeof row.isRead === 'boolean')).toBe(true);
    const oldest = await request(app).get('/api/notifications').query({ sort: 'oldest', limit: 2 }).set('Authorization', `Bearer ${adminToken}`);
    expect(oldest.status).toBe(200);
    expect(new Date(oldest.body.data.notifications[0].createdAt) <= new Date(oldest.body.data.notifications[1].createdAt)).toBe(true);
    expect((await request(app).get('/api/notifications').query({ category: 'NOT_A_CATEGORY' }).set('Authorization', `Bearer ${adminToken}`)).status).toBe(400);
  });

  it('enforces ownership and never deletes business records with a notification', async () => {
    const event = await makeEvent(3, 'Notification deletion safety event');
    const registration = await request(app).post(`/api/registrations/${event.id}`).set('Authorization', `Bearer ${token}`);
    expect(registration.status).toBe(201);
    const organizerNotice = await prisma.notification.findFirst({ where: { userId: admin.id, eventId: event.id, type: 'REGISTRATION' } });
    expect(organizerNotice).not.toBeNull();

    expect((await request(app).patch(`/api/notifications/${organizerNotice.id}/read`).set('Authorization', `Bearer ${otherToken}`)).status).toBe(404);
    expect((await request(app).delete(`/api/notifications/${organizerNotice.id}`).set('Authorization', `Bearer ${otherToken}`)).status).toBe(404);
    expect((await request(app).patch(`/api/notifications/${organizerNotice.id}/unread`).set('Authorization', `Bearer ${adminToken}`)).status).toBe(200);
    expect((await prisma.notification.findUnique({ where: { id: organizerNotice.id } })).readAt).toBeNull();
    expect((await request(app).patch(`/api/notifications/${organizerNotice.id}/read`).set('Authorization', `Bearer ${adminToken}`)).status).toBe(200);
    expect((await request(app).get('/api/notifications/unread-count').set('Authorization', `Bearer ${adminToken}`)).body.data.count).toBeGreaterThanOrEqual(0);

    expect((await request(app).delete(`/api/notifications/${organizerNotice.id}`).set('Authorization', `Bearer ${adminToken}`)).status).toBe(200);
    expect(await prisma.event.findUnique({ where: { id: event.id } })).not.toBeNull();
    expect(await prisma.registration.findUnique({ where: { id: registration.body.data.registration.id } })).not.toBeNull();
  });

  it('supports bulk read and bulk delete for owned notifications only', async () => {
    const event = await makeEvent(3, 'Bulk notification event');
    await request(app).post(`/api/registrations/${event.id}`).set('Authorization', `Bearer ${token}`);
    const rows = await prisma.notification.findMany({ where: { userId: admin.id, eventId: event.id }, take: 2 });
    const ids = rows.map((row) => row.id);
    expect(ids.length).toBeGreaterThan(0);
    const read = await request(app).post('/api/notifications/bulk-read').set('Authorization', `Bearer ${adminToken}`).send({ ids });
    expect(read.status).toBe(200);
    expect(read.body.data.updated).toBe(ids.length);
    expect((await prisma.notification.count({ where: { id: { in: ids }, readAt: { not: null } } }))).toBe(ids.length);
    const removed = await request(app).delete('/api/notifications/bulk-delete').set('Authorization', `Bearer ${adminToken}`).send({ ids });
    expect(removed.status).toBe(200);
    expect(removed.body.data.deleted).toBe(ids.length);
    expect(await prisma.event.findUnique({ where: { id: event.id } })).not.toBeNull();
    expect((await request(app).post('/api/notifications/bulk-read').set('Authorization', `Bearer ${token}`).send({ ids })).status).toBe(200);
  });

  it('searches by related event title and participant name', async () => {
    const event = await makeEvent(3, 'Orchid Charity Gala');
    const registration = await request(app).post(`/api/registrations/${event.id}`).set('Authorization', `Bearer ${token}`);
    expect(registration.status).toBe(201);
    const notice = await prisma.notification.create({
      data: {
        userId: admin.id,
        eventId: event.id,
        registrationId: registration.body.data.registration.id,
        type: 'REGISTRATION',
        title: 'Manual audit',
        message: 'Review the registration record.',
      },
    });

    const byEvent = await request(app).get('/api/notifications').query({ q: 'orchid charity', notificationId: notice.id }).set('Authorization', `Bearer ${adminToken}`);
    expect(byEvent.status).toBe(200);
    expect(byEvent.body.data.notifications).toHaveLength(1);
    expect(byEvent.body.data.notifications[0].relatedLabel).toBe('Orchid Charity Gala');

    const byParticipant = await request(app).get('/api/notifications').query({ q: 'participant', notificationId: notice.id }).set('Authorization', `Bearer ${adminToken}`);
    expect(byParticipant.status).toBe(200);
    expect(byParticipant.body.data.notifications).toHaveLength(1);
    expect(byParticipant.body.data.notifications[0].participantName).toBe('Participant');
  });

  it('filters by inclusive dates and separates payment notices from other system notices', async () => {
    const notice = await prisma.notification.create({
      data: { userId: participant.id, type: 'PAYMENT_SUCCESS', title: 'Payment received', message: 'Your order was paid.' },
    });
    const day = notice.createdAt.toISOString().slice(0, 10);
    const sameDay = await request(app).get('/api/notifications').query({ from: day, to: day, notificationId: notice.id }).set('Authorization', `Bearer ${token}`);
    expect(sameDay.status).toBe(200);
    expect(sameDay.body.data.notifications).toHaveLength(1);

    const later = new Date(notice.createdAt.getTime() + 86400000 * 2).toISOString().slice(0, 10);
    const outside = await request(app).get('/api/notifications').query({ from: later, notificationId: notice.id }).set('Authorization', `Bearer ${token}`);
    expect(outside.body.data.notifications).toHaveLength(0);

    const payments = await request(app).get('/api/notifications').query({ category: 'PAYMENTS', notificationId: notice.id }).set('Authorization', `Bearer ${token}`);
    expect(payments.body.data.notifications).toHaveLength(1);
    expect(payments.body.data.notifications[0].category).toBe('PAYMENTS');
    const other = await request(app).get('/api/notifications').query({ category: 'SYSTEM', notificationId: notice.id }).set('Authorization', `Bearer ${token}`);
    expect(other.body.data.notifications).toHaveLength(0);

    const invalidRange = await request(app).get('/api/notifications').query({ from: later, to: day }).set('Authorization', `Bearer ${token}`);
    expect(invalidRange.status).toBe(400);
  });

  it('restricts notification and subscriber routes to the two workspace roles', async () => {
    expect((await request(app).get('/api/notifications')).status).toBe(401);
    expect((await request(app).get('/api/notifications').set('Authorization', `Bearer ${token}`)).status).toBe(200);
    expect((await request(app).get('/api/notifications').set('Authorization', `Bearer ${adminToken}`)).status).toBe(200);
    expect((await request(app).get('/api/organizer/subscribers').set('Authorization', `Bearer ${adminToken}`)).status).toBe(200);
    expect((await request(app).get('/api/organizer/subscribers').set('Authorization', `Bearer ${token}`)).status).toBe(403);
    expect((await request(app).post('/api/notifications/bulk-read').set('Authorization', `Bearer ${adminToken}`).send({ ids: ['not-a-uuid'] })).status).toBe(400);
  });

  it('reports skipped ids instead of touching another user’s notification in a bulk action', async () => {
    const owned = await prisma.notification.create({ data: { userId: admin.id, type: 'SYSTEM', title: 'Bulk owned', message: 'Owned by organizer.' } });
    const foreign = await prisma.notification.create({ data: { userId: other.id, type: 'SYSTEM', title: 'Bulk foreign', message: 'Owned by another participant.' } });
    const response = await request(app).post('/api/notifications/bulk-read').set('Authorization', `Bearer ${adminToken}`).send({ ids: [owned.id, foreign.id, owned.id] });
    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ requested: 2, updated: 1, skipped: 1 });
    expect((await prisma.notification.findUnique({ where: { id: foreign.id } })).readAt).toBeNull();
  });

  it('deduplicates repeated notification deliveries for the same reference', async () => {
    const event = await makeEvent(3, 'Duplicate notice event');
    const registration = await request(app).post(`/api/registrations/${event.id}`).set('Authorization', `Bearer ${token}`);
    const payload = {
      userId: admin.id,
      eventId: event.id,
      registrationId: registration.body.data.registration.id,
      type: 'ATTENDANCE_UPDATE',
      title: 'Duplicate probe',
      message: 'The same delivery was retried.',
    };
    expect(await notificationService.createNotification(payload)).not.toBeNull();
    expect(await notificationService.createNotification(payload)).toBeNull();
    expect(await prisma.notification.count({ where: { title: 'Duplicate probe' } })).toBe(1);
  });

  it('keeps a notification readable after its linked event is deleted', async () => {
    const event = await makeEvent(3, 'Deleted link event');
    const notice = await prisma.notification.create({
      data: { userId: admin.id, eventId: event.id, type: 'NEW_EVENT', title: 'Deleted event notice', message: 'This event no longer exists.' },
    });
    await prisma.event.delete({ where: { id: event.id } });
    const response = await request(app).get('/api/notifications').query({ notificationId: notice.id }).set('Authorization', `Bearer ${adminToken}`);
    expect(response.status).toBe(200);
    expect(response.body.data.notifications[0].event).toBeNull();
    expect(response.body.data.notifications[0].relatedLabel).toBe('');
  });

  it('notifies participants about registration confirmation, attendance and unsubscription', async () => {
    const event = await makeEvent(3, 'Participant notification trigger event');
    const registration = await request(app).post(`/api/registrations/${event.id}`).set('Authorization', `Bearer ${token}`);
    expect(registration.status).toBe(201);
    const confirmation = await prisma.notification.findFirst({ where: { userId: participant.id, eventId: event.id, registrationId: registration.body.data.registration.id, title: 'Registration Successful' } });
    expect(confirmation).not.toBeNull();
    await request(app).patch(`/api/organizer/events/${event.id}/attendance/${registration.body.data.registration.id}`).set('Authorization', `Bearer ${adminToken}`).send({ attendance: 'ATTENDED' });
    expect(await prisma.notification.count({ where: { userId: participant.id, eventId: event.id, type: 'ATTENDANCE_UPDATE' } })).toBe(1);
    const beforeUnsubscribe = new Date();
    expect((await request(app).post('/api/subscriptions').set('Authorization', `Bearer ${token}`)).status).toBe(201);
    expect((await request(app).delete('/api/subscriptions').set('Authorization', `Bearer ${token}`)).status).toBe(200);
    const organizer = await prisma.user.findFirst({ where: { role: 'ORGANIZER', isActive: true }, select: { id: true } });
    expect(await prisma.notification.count({ where: { userId: organizer.id, type: 'SUBSCRIPTION_CANCELLED', createdAt: { gte: beforeUnsubscribe } } })).toBeGreaterThan(0);
  });

  it('changes a password only when the current password is correct', async () => {
    const wrong = await request(app).put('/api/profile/password').set('Authorization', `Bearer ${token}`).send({ currentPassword: 'nope', newPassword: 'AnotherPass123!' });
    expect(wrong.status).toBe(400);
    const changed = await request(app).put('/api/profile/password').set('Authorization', `Bearer ${token}`).send({ currentPassword: 'StrongPass123!', newPassword: 'AnotherPass123!' });
    expect(changed.status).toBe(200);
    expect((await request(app).get('/api/settings/preferences').set('Authorization', `Bearer ${token}`)).status).toBe(401);
    const relogin = await request(app).post('/api/auth/login').send({ email: participant.email, password: 'AnotherPass123!' });
    expect(relogin.status).toBe(200);
    token = relogin.body.data.token;
    expect((await request(app).get('/api/settings/preferences').set('Authorization', `Bearer ${token}`)).body.data.notifyEvents).toBe(true);
  });
});

describe('validation and pagination contracts', () => {
  it('parses string booleans without treating "false" as true', async () => {
    const startsAt = Date.now() + 259200000;
    const response = await request(app).post('/api/events').set('Authorization', `Bearer ${adminToken}`).send({
      title: 'Boolean parsing event',
      description: 'Checks that string false values remain false.',
      eventDate: new Date(startsAt).toISOString(),
      endAt: new Date(startsAt + 3600000).toISOString(),
      registrationDeadline: new Date(startsAt - 3600000).toISOString(),
      location: 'Test location',
      capacity: 3,
      reminderEnabled: 'false',
      collectMoney: 'false',
    });
    expect(response.status).toBe(201);
    expect(response.body.data.event.reminderEnabled).toBe(false);
    expect(response.body.data.event.collectMoney).toBe(false);
  });

  it('returns per-field validation errors for invalid profile updates', async () => {
    const response = await request(app).put('/api/profile').set('Authorization', `Bearer ${token}`).send({ name: '', mobile: 'not-a-phone' });
    expect(response.status).toBe(400);
    expect(response.body.errors.map((issue) => issue.path?.[0])).toEqual(expect.arrayContaining(['name', 'mobile']));
  });

  it('paginates organizer events and participant registrations, and validates attendance ids', async () => {
    const organizerPage = await request(app).get('/api/organizer/events?page=1&limit=1').set('Authorization', `Bearer ${adminToken}`);
    expect(organizerPage.status).toBe(200);
    expect(organizerPage.body.data.events.length).toBeLessThanOrEqual(1);
    expect(organizerPage.body.data.pagination).toMatchObject({ page: 1, limit: 1 });

    const mine = await request(app).get('/api/registrations/my?page=1&limit=1').set('Authorization', `Bearer ${token}`);
    expect(mine.status).toBe(200);
    expect(mine.body.data.pagination).toMatchObject({ page: 1, limit: 1 });

    const invalidAttendance = await request(app).patch('/api/organizer/events/not-a-uuid/attendance/also-invalid').set('Authorization', `Bearer ${adminToken}`).send({ attendance: 'ATTENDED' });
    expect(invalidAttendance.status).toBe(400);
  });

  it('accepts feedback after an event ends and keeps past event details available', async () => {
    const event = await makeEvent(3, 'Feedback Event');
    const registered = await request(app).post(`/api/registrations/${event.id}`).set('Authorization', `Bearer ${token}`).send({});
    expect(registered.status).toBe(201);
    await prisma.event.update({
      where: { id: event.id },
      data: {
        eventDate: new Date(Date.now() - 7200000),
        endAt: new Date(Date.now() - 3600000),
        registrationDeadline: new Date(Date.now() - 10800000),
      },
    });
    expect((await request(app).get(`/api/events/${event.id}`)).status).toBe(200);

    const submitted = await request(app).post('/api/feedback').set('Authorization', `Bearer ${token}`).send({ eventId: event.id, content: 'A genuinely useful and welcoming event.', rating: 5 });
    expect(submitted.status).toBe(201);
    expect(submitted.body.data.feedback.rating).toBe(5);
    expect((await request(app).post('/api/feedback').set('Authorization', `Bearer ${token}`).send({ eventId: event.id, content: 'Submitting the same feedback again.' })).status).toBe(409);
    expect((await request(app).post('/api/feedback').set('Authorization', `Bearer ${otherToken}`).send({ eventId: event.id, content: 'This participant did not attend.' })).status).toBe(404);
  });
});

describe('profile photo management', () => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64');

  it('stores, serves, removes, and never exposes the internal file reference', async () => {
    const invalid = await request(app)
      .post('/api/profile/photo')
      .set('Authorization', `Bearer ${token}`)
      .attach('file', Buffer.from('not an image'), { filename: 'avatar.png', contentType: 'image/png' });
    expect(invalid.status).toBe(400);

    const truncated = await request(app)
      .post('/api/profile/photo')
      .set('Authorization', `Bearer ${token}`)
      .attach('file', png.subarray(0, 20), { filename: 'broken.png', contentType: 'image/png' });
    expect(truncated.status).toBe(400);

    const oversized = await request(app)
      .post('/api/profile/photo')
      .set('Authorization', `Bearer ${token}`)
      .attach('file', Buffer.concat([png, Buffer.alloc(2 * 1024 * 1024)]), { filename: 'huge.png', contentType: 'image/png' });
    expect(oversized.status).toBe(400);
    expect(oversized.body.message).toMatch(/2 MB/);

    const uploaded = await request(app)
      .post('/api/profile/photo')
      .set('Authorization', `Bearer ${token}`)
      .attach('file', png, { filename: 'my-avatar.png', contentType: 'image/png' });
    expect(uploaded.status).toBe(200);
    expect(uploaded.body.data).not.toHaveProperty('photoUrl', 'my-avatar.png');

    const profile = await request(app).get('/api/profile').set('Authorization', `Bearer ${token}`);
    expect(profile.body.data.user.hasPhoto).toBe(true);
    expect(profile.body.data.user).not.toHaveProperty('photoUrl');

    const downloaded = await request(app).get('/api/profile/photo').set('Authorization', `Bearer ${token}`);
    expect(downloaded.status).toBe(200);
    expect(downloaded.headers['content-type']).toMatch(/image\/png/);
    expect(Buffer.from(downloaded.body).subarray(0, 4)).toEqual(png.subarray(0, 4));
    expect((await request(app).get('/api/profile/photo').set('Authorization', `Bearer ${otherToken}`)).status).toBe(404);

    const removed = await request(app).delete('/api/profile/photo').set('Authorization', `Bearer ${token}`);
    expect(removed.status).toBe(200);
    expect((await request(app).get('/api/profile/photo').set('Authorization', `Bearer ${token}`)).status).toBe(404);
    expect((await prisma.user.findUnique({ where: { id: participant.id }, select: { photoUrl: true } })).photoUrl).toBeNull();
  });
});

describe('role-specific profiles and settings', () => {
  it('keeps organizer and participant profile fields behind their roles and denies identity changes', async () => {
    const organizerUpdate = await request(app)
      .put('/api/profile')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Organizer Profile', mobile: '1234567890', designation: 'Event Director', location: 'Bengaluru' });
    expect(organizerUpdate.status).toBe(200);
    expect(organizerUpdate.body.data.user.designation).toBe('Event Director');
    expect(organizerUpdate.body.data.user.roleLabel).toBe('Organizer');
    expect(organizerUpdate.body.data.user).not.toHaveProperty('photoUrl');

    const participantUpdate = await request(app)
      .put('/api/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Participant Profile', mobile: '1234567890', dateOfBirth: '1998-04-12',
        city: 'Pune', state: 'Maharashtra', countryName: 'India',
      });
    expect(participantUpdate.status).toBe(200);
    expect(participantUpdate.body.data.user.dateOfBirth).toBe('1998-04-12');
    expect(participantUpdate.body.data.user.city).toBe('Pune');
    expect(participantUpdate.body.data.user.country).toBe('India');
    expect(participantUpdate.body.data.user.roleLabel).toBe('Participant');

    expect((await request(app).put('/api/profile').set('Authorization', `Bearer ${token}`).send({ name: 'Cross Role', designation: 'Not allowed' })).status).toBe(403);
    expect((await request(app).put('/api/profile').set('Authorization', `Bearer ${adminToken}`).send({ name: 'Cross Role', city: 'Not allowed' })).status).toBe(403);
    expect((await request(app).put('/api/profile').set('Authorization', `Bearer ${token}`).send({ name: 'Changed', userId: admin.id })).status).toBe(400);
    expect((await request(app).put('/api/profile').set('Authorization', `Bearer ${token}`).send({ name: 'Changed', role: 'ORGANIZER' })).status).toBe(400);
  });

  it('exposes role-specific overview totals and a private data export', async () => {
    const organizerOverview = await request(app).get('/api/profile/overview').set('Authorization', `Bearer ${adminToken}`);
    expect(organizerOverview.status).toBe(200);
    expect(organizerOverview.body.data.totalEventsCreated).toBeGreaterThanOrEqual(0);
    expect(organizerOverview.body.data.totalParticipants).toBeGreaterThanOrEqual(0);
    expect(organizerOverview.body.data.verificationStatus).toBeTruthy();

    const participantOverview = await request(app).get('/api/profile/overview').set('Authorization', `Bearer ${token}`);
    expect(participantOverview.status).toBe(200);
    expect(participantOverview.body.data).toMatchObject({
      totalRegistrations: expect.any(Number),
      upcomingEvents: expect.any(Number),
      completedEvents: expect.any(Number),
      cancelledRegistrations: expect.any(Number),
    });

    const exported = await request(app).get('/api/profile/export').set('Authorization', `Bearer ${token}`);
    expect(exported.status).toBe(200);
    expect(exported.body.data.profile.email).toBe(participant.email);
    expect(Array.isArray(exported.body.data.registrations)).toBe(true);
    expect(exported.body.data).not.toHaveProperty('events');
  });

  it('persists appearance, notification, privacy and role-specific preference fields', async () => {
    const saved = await request(app)
      .put('/api/settings/preferences')
      .set('Authorization', `Bearer ${token}`)
      .send({
        theme: 'system', compactLayout: true, emailNotifications: false,
        profileVisibility: 'PUBLIC', preferredCategories: 'Workshop,Conference',
        registrationConfirmations: false,
      });
    expect(saved.status).toBe(200);
    expect(saved.body.data.theme).toBe('system');
    expect(saved.body.data.compactLayout).toBe(true);
    expect(saved.body.data.emailNotifications).toBe(false);
    expect(saved.body.data.profileVisibility).toBe('PUBLIC');
    expect(saved.body.data.preferredCategories).toBe('Workshop,Conference');

    const reloaded = await request(app).get('/api/settings/preferences').set('Authorization', `Bearer ${token}`);
    expect(reloaded.body.data).toMatchObject({
      theme: 'system', compactLayout: true, emailNotifications: false,
      profileVisibility: 'PUBLIC', preferredCategories: 'Workshop,Conference',
      registrationConfirmations: false,
    });

    const organizerPrefs = await request(app)
      .put('/api/settings/preferences')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reminderLeadHours: 12, defaultTicketKind: 'VIP', payoutEnabled: true, payoutMethod: 'UPI' });
    expect(organizerPrefs.status).toBe(200);
    expect(organizerPrefs.body.data.reminderLeadHours).toBe(12);
    expect(organizerPrefs.body.data.payoutMethod).toBe('UPI');

    expect((await request(app).put('/api/settings/preferences').set('Authorization', `Bearer ${token}`).send({ theme: 'neon' })).status).toBe(400);
    expect((await request(app).put('/api/settings/preferences').set('Authorization', `Bearer ${token}`).send({ compactLayout: 'yes' })).status).toBe(400);
    expect((await request(app).put('/api/settings/preferences').set('Authorization', `Bearer ${token}`).send({ payoutEnabled: true })).status).toBe(403);
    expect((await request(app).put('/api/settings/preferences').set('Authorization', `Bearer ${adminToken}`).send({ preferredCategories: 'Workshop' })).status).toBe(403);
  });

  it('stores organization details and serves its logo only to the owning organizer', async () => {
    const denied = await request(app).get('/api/organization').set('Authorization', `Bearer ${token}`);
    expect(denied.status).toBe(403);

    const saved = await request(app)
      .put('/api/organization')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Eventora Test Organization', email: 'hello@example.test',
        contactNumber: '1234567890', website: 'https://example.test',
        address: '12 Test Street', description: 'A test organizer workspace.',
      });
    expect(saved.status).toBe(200);
    expect(saved.body.data.organization.name).toBe('Eventora Test Organization');
    expect(saved.body.data.organization).not.toHaveProperty('logoUrl');

    const reloaded = await request(app).get('/api/organization').set('Authorization', `Bearer ${adminToken}`);
    expect(reloaded.body.data.organization.website).toBe('https://example.test');
    expect(reloaded.body.data.organization.hasLogo).toBe(false);

    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64');
    const uploaded = await request(app)
      .post('/api/organization/logo')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', png, { filename: 'logo.png', contentType: 'image/png' });
    expect(uploaded.status).toBe(200);
    expect(uploaded.body.data.logoUrl).toBe('/api/organization/logo');

    const logo = await request(app).get('/api/organization/logo').set('Authorization', `Bearer ${adminToken}`);
    expect(logo.status).toBe(200);
    expect(logo.headers['content-type']).toMatch(/image\/png/);
    expect(logo.headers['cache-control']).toMatch(/private/);
    expect((await request(app).get('/api/organization/logo').set('Authorization', `Bearer ${token}`)).status).toBe(403);

    expect((await request(app).delete('/api/organization/logo').set('Authorization', `Bearer ${adminToken}`)).status).toBe(200);
    expect((await request(app).get('/api/organization/logo').set('Authorization', `Bearer ${adminToken}`)).status).toBe(404);
  });
});
