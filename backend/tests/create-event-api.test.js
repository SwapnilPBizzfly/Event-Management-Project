'use strict';

require('../src/config/env');
const fs = require('node:fs/promises');
const path = require('node:path');
const request = require('supertest');
const app = require('../src/app');
const { prisma } = require('../src/config/prisma');
const { UPLOAD_DIR } = require('../src/services/eventImageService');

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2AAAAAElFTkSuQmCC',
  'base64',
);

async function createUser(role, label) {
  const email = `${label}-${suffix}@example.test`;
  const response = await request(app).post('/api/auth/register')
    .send({ name: label, email, password: 'StrongPass123!' });
  if (response.status !== 201) throw new Error(JSON.stringify(response.body));
  const user = response.body.data.user;
  await prisma.user.update({
    where: { id: user.id },
    data: { role, mobile: '1234567890' },
  });
  const login = await request(app).post('/api/auth/login').send({ email, password: 'StrongPass123!' });
  return { user: { ...user, role }, token: login.body.data.token };
}

const pad = (value) => String(value).padStart(2, '0');
const parts = (date) => ({
  date: date.toISOString().slice(0, 10),
  time: date.toISOString().slice(11, 16),
});

function payload(overrides = {}) {
  const start = parts(new Date(Date.now() + 3 * 86400000));
  const end = parts(new Date(start.date === parts(new Date(Date.now() + 3 * 86400000 + 3600000)).date
    ? Date.now() + 3 * 86400000 + 3600000
    : Date.now() + 3 * 86400000 + 3600000));
  const deadline = parts(new Date(Date.now() + 86400000));
  return {
    title: 'Golden Hybrid Conference',
    description: 'A complete conference with an in-person venue and a live stream.',
    category: 'CONFERENCE',
    capacity: '120',
    startDate: start.date,
    startTime: start.time,
    endDate: end.date,
    endTime: end.time,
    registrationDeadlineDate: deadline.date,
    registrationDeadlineTime: deadline.time,
    timezoneOffset: '+00:00',
    venueType: 'HYBRID',
    venueName: 'Grand Hall',
    address: '12 Gold Street',
    city: 'Mumbai',
    state: 'MH',
    postalCode: '400001',
    meetingPlatform: 'ZOOM',
    meetingUrl: 'https://zoom.us/j/987654',
    meetingInstructions: 'Waiting room opens 15 minutes early.',
    ticketType: 'PAID',
    price: '49.50',
    currency: 'INR',
    minQuantity: '1',
    maxQuantity: '4',
    enableOnlineRegistration: 'true',
    requireOrganizerApproval: 'false',
    allowRegistrationCancellation: 'true',
    enableWaitlist: 'true',
    sendRegistrationConfirmationEmail: 'true',
    acceptTermsAndConditions: 'true',
    visibility: 'PUBLIC',
    ...overrides,
  };
}

let organizer, participant, otherOrganizer, organizerToken, participantToken, otherToken;

beforeAll(async () => {
  ({ user: organizer, token: organizerToken } = await createUser('ORGANIZER', 'CeOrganizer'));
  ({ user: participant, token: participantToken } = await createUser('PARTICIPANT', 'CeParticipant'));
  ({ user: otherOrganizer, token: otherToken } = await createUser('ORGANIZER', 'CeOther'));
});

afterAll(async () => {
  const ids = [organizer?.id, participant?.id, otherOrganizer?.id].filter(Boolean);
  if (ids.length) {
    const eventOwners = [organizer?.id, otherOrganizer?.id].filter(Boolean);
    const covers = await prisma.event.findMany({
      where: { organizerId: { in: eventOwners } },
      select: { imageFile: true },
    });
    for (const { imageFile } of covers) {
      if (imageFile) await fs.unlink(path.join(UPLOAD_DIR, imageFile)).catch(() => {});
    }
    await prisma.event.deleteMany({ where: { organizerId: { in: eventOwners } } });
    await prisma.registration.deleteMany({ where: { participantId: { in: ids } } });
    await prisma.activityLog.deleteMany({ where: { adminId: { in: ids } } });
    await prisma.notification.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
  }
  await prisma.$disconnect();
});

const post = (body, token = organizerToken) => request(app)
  .post('/api/organizer/events')
  .set('Authorization', `Bearer ${token}`)
  .send(body);

function multipartEvent(method, url, overrides = {}, { image = true, removeImage = false } = {}) {
  let builder = request(app)[method](url).set('Authorization', `Bearer ${organizerToken}`);
  const fields = { ...payload(overrides), removeImage: String(removeImage) };
  Object.entries(fields).forEach(([key, value]) => { builder = builder.field(key, String(value)); });
  if (image) builder = builder.attach('image', PNG, { filename: 'cover.png', contentType: 'image/png' });
  return builder;
}

describe('POST /api/organizer/events', () => {
  it('requires an authenticated organizer', async () => {
    expect((await request(app).post('/api/organizer/events').send(payload())).status).toBe(401);
    expect((await post(payload(), participantToken)).status).toBe(403);
  });

  it('returns field-level errors for an empty form', async () => {
    const response = await post({});
    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
    expect(Array.isArray(response.body.errors)).toBe(true);
    const paths = response.body.errors.map((issue) => issue.path?.[0]);
    expect(paths).toEqual(expect.arrayContaining(['title', 'category', 'capacity', 'acceptTermsAndConditions']));
  });

  it('persists all related sections for a valid hybrid paid event', async () => {
    const response = await post(payload());
    expect(response.status).toBe(201);
    const event = await prisma.event.findUnique({
      where: { id: response.body.data.event.id },
      include: { eventVenue: true, eventTicket: true, registrationSettings: true },
    });
    expect(event.organizerId).toBe(organizer.id);
    expect(event.eventCategory).toBe('CONFERENCE');
    expect(event.eventType).toBe('CONFERENCE');
    expect(event.visibility).toBe('PUBLIC');
    expect(event.venueType).toBe('HYBRID');
    expect(event.collectMoney).toBe(true);
    expect(Number(event.amountPerPerson)).toBe(49.5);
    expect(event.eventVenue.venueName).toBe('Grand Hall');
    expect(event.eventVenue.postalCode).toBe('400001');
    expect(event.eventVenue.meetingUrl).toBe('https://zoom.us/j/987654');
    expect(event.eventTicket.ticketType).toBe('PAID');
    expect(event.eventTicket.maxQuantity).toBe(4);
    expect(event.registrationSettings.enableWaitlist).toBe(true);
    expect(event.registrationSettings.acceptTermsAndConditions).toBe(true);
  });

  it('validates conditional venue and ticket rules', async () => {
    const physical = await post(payload({ venueType: 'PHYSICAL', venueName: '', address: '', city: '', state: '', postalCode: '' }));
    expect(physical.status).toBe(400);
    expect(physical.body.errors.map((issue) => issue.path?.[0])).toEqual(expect.arrayContaining(['venueName', 'address', 'city', 'state', 'postalCode']));

    const online = await post(payload({ venueType: 'ONLINE', meetingUrl: 'http://insecure.test' }));
    expect(online.status).toBe(400);
    expect(online.body.errors.some((issue) => issue.path?.[0] === 'meetingUrl')).toBe(true);

    const reversed = await post(payload({ endTime: '00:00' }));
    expect(reversed.status).toBe(400);

    const noTerms = await post(payload({ acceptTermsAndConditions: 'false' }));
    expect(noTerms.status).toBe(400);
    expect(noTerms.body.errors.some((issue) => issue.path?.[0] === 'acceptTermsAndConditions')).toBe(true);
  });

  it('forces zero price and single-seat limits for free tickets', async () => {
    const response = await post(payload({
      title: 'Free Community Meetup',
      ticketType: 'FREE', price: '999', minQuantity: '9', maxQuantity: '20',
    }));
    expect(response.status).toBe(201);
    const ticket = await prisma.eventTicket.findUnique({ where: { eventId: response.body.data.event.id } });
    expect(Number(ticket.price)).toBe(0);
    expect(ticket.minQuantity).toBe(1);
    expect(ticket.maxQuantity).toBe(1);
  });

  it('accepts a validated multipart image and serves it from the event endpoints', async () => {
    const start = parts(new Date(Date.now() + 4 * 86400000));
    const deadline = parts(new Date(Date.now() + 86400000));
    let requestBuilder = request(app).post('/api/organizer/events')
      .set('Authorization', `Bearer ${organizerToken}`)
      .field('title', 'Image Upload Event')
      .field('description', 'An event with a validated cover image.')
      .field('category', 'WORKSHOP')
      .field('capacity', '10')
      .field('startDate', start.date)
      .field('startTime', start.time)
      .field('endDate', start.date)
      .field('endTime', '23:59')
      .field('registrationDeadlineDate', deadline.date)
      .field('registrationDeadlineTime', deadline.time)
      .field('timezoneOffset', '+00:00')
      .field('venueType', 'PHYSICAL')
      .field('venueName', 'Studio')
      .field('address', '1 Studio Lane')
      .field('city', 'Delhi')
      .field('state', 'DL')
      .field('postalCode', '110001')
      .field('ticketType', 'FREE')
      .field('acceptTermsAndConditions', 'true')
      .field('visibility', 'PUBLIC');
    requestBuilder = requestBuilder.attach('image', PNG, { filename: 'cover.png', contentType: 'image/png' });
    const response = await requestBuilder;
    expect(response.status).toBe(201);
    const imageUrl = response.body.data.event.imageUrl;
    const imagePath = new URL(imageUrl).pathname;
    expect(imageUrl).toMatch(/^https?:\/\//);
    expect(imagePath).toContain('/uploads/events/');

    const id = response.body.data.event.id;
    const staticImage = await request(app).get(imagePath);
    expect(staticImage.status).toBe(200);
    expect(staticImage.headers['content-type']).toMatch(/image\/png/);
    expect(staticImage.headers['cross-origin-resource-policy']).toBe('cross-origin');
    expect(staticImage.headers['cache-control']).toContain('immutable');
    expect(Buffer.compare(staticImage.body, PNG)).toBe(0);

    const ownerImage = await request(app).get(`/api/organizer/events/${id}/image`).set('Authorization', `Bearer ${organizerToken}`);
    expect(ownerImage.status).toBe(200);
    expect(ownerImage.headers['content-type']).toMatch(/image\/png/);
    expect(Buffer.compare(ownerImage.body, PNG)).toBe(0);
    const publicImage = await request(app).get(`/api/events/${id}/image`);
    expect(publicImage.status).toBe(200);
    expect(publicImage.headers['cross-origin-resource-policy']).toBe('cross-origin');
    expect((await request(app).get(`/api/organizer/events/${id}/image`).set('Authorization', `Bearer ${otherToken}`)).status).toBe(404);

    const detail = await request(app).get(`/api/events/${id}`);
    expect(detail.status).toBe(200);
    expect(new URL(detail.body.data.event.imageUrl).pathname).toBe(imagePath);
    expect(detail.body.data.event.imageFile).toBeUndefined();
    expect(detail.body.data.event.imageMimeType).toBeUndefined();

    const listed = await request(app).get('/api/events?q=Image%20Upload%20Event');
    expect(listed.status).toBe(200);
    const card = listed.body.data.events.find((event) => event.id === id);
    expect(card?.imageUrl && new URL(card.imageUrl).pathname).toBe(imagePath);
    expect(card?.imageFile).toBeUndefined();

    const organizerList = await request(app).get('/api/organizer/events?q=Image%20Upload%20Event')
      .set('Authorization', `Bearer ${organizerToken}`);
    expect(organizerList.status).toBe(200);
    const managed = organizerList.body.data.events.find((event) => event.id === id);
    expect(managed?.imageUrl && new URL(managed.imageUrl).pathname).toBe(imagePath);
    expect(managed?.imageFile).toBeUndefined();
  });

  it('rejects unsupported uploads', async () => {
    const body = payload({ title: 'Bad Image Event', venueType: 'ONLINE' });
    const fields = Object.entries(body).filter(([key]) => key !== 'image');
    let requestBuilder = request(app).post('/api/organizer/events').set('Authorization', `Bearer ${organizerToken}`);
    fields.forEach(([key, value]) => { requestBuilder = requestBuilder.field(key, String(value)); });
    requestBuilder = requestBuilder.attach('image', Buffer.from('<script>alert(1)</script>'), {
      filename: 'bad.svg', contentType: 'image/svg+xml',
    });
    const response = await requestBuilder;
    expect(response.status).toBe(400);
  });
});

describe('organizer event detail, update and delete', () => {
  it('scopes reads to the owning organizer', async () => {
    const created = await post(payload({ title: 'Scoped Event' }));
    expect(created.status).toBe(201);
    const id = created.body.data.event.id;
    expect((await request(app).get(`/api/organizer/events/${id}`).set('Authorization', `Bearer ${organizerToken}`)).status).toBe(200);
    expect((await request(app).get(`/api/organizer/events/${id}`).set('Authorization', `Bearer ${otherToken}`)).status).toBe(404);
  });

  it('replaces and removes a cover image without leaving stale files', async () => {
    const created = await multipartEvent('post', '/api/organizer/events', { title: 'Cover Update Event' });
    expect(created.status).toBe(201);
    const id = created.body.data.event.id;
    const firstUrl = created.body.data.event.imageUrl;
    const firstPath = new URL(firstUrl).pathname;
    expect((await request(app).get(firstPath)).status).toBe(200);

    const replaced = await multipartEvent('put', `/api/organizer/events/${id}`, { title: 'Cover Replaced Event' });
    expect(replaced.status).toBe(200);
    const secondUrl = replaced.body.data.event.imageUrl;
    expect(secondUrl).not.toBe(firstUrl);
    expect((await request(app).get(firstPath)).status).toBe(404);
    expect((await request(app).get(new URL(secondUrl).pathname)).status).toBe(200);

    const removed = await multipartEvent('put', `/api/organizer/events/${id}`, { title: 'Cover Removed Event' }, {
      image: false,
      removeImage: true,
    });
    expect(removed.status).toBe(200);
    expect(removed.body.data.event.imageUrl).toBeNull();
    expect(removed.body.data.event.hasImage).toBe(false);
    expect((await request(app).get(new URL(secondUrl).pathname)).status).toBe(404);
  });

  it('updates all sections through a transaction and deletes empty events', async () => {
    const created = await post(payload({ title: 'Editable Event' }));
    expect(created.status).toBe(201);
    const id = created.body.data.event.id;
    const updated = await request(app).put(`/api/organizer/events/${id}`)
      .set('Authorization', `Bearer ${organizerToken}`)
      .send(payload({ title: 'Updated Event', venueType: 'ONLINE', ticketType: 'FREE', price: '50', capacity: '80' }));
    expect(updated.status).toBe(200);
    const event = await prisma.event.findUnique({
      where: { id },
      include: { eventVenue: true, eventTicket: true },
    });
    expect(event.title).toBe('Updated Event');
    expect(event.capacity).toBe(80);
    expect(event.eventVenue.venueName).toBeNull();
    expect(event.eventTicket.ticketType).toBe('FREE');
    expect(Number(event.eventTicket.price)).toBe(0);

    const removed = await request(app).delete(`/api/organizer/events/${id}`).set('Authorization', `Bearer ${organizerToken}`);
    expect(removed.status).toBe(200);
    expect(removed.body.data.deleted).toBe(true);
    expect(await prisma.event.findUnique({ where: { id } })).toBeNull();
  });
});
