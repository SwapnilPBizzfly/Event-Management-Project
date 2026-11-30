'use strict';

require('../src/config/env');
const crypto = require('node:crypto');
const request = require('supertest');
const { afterAll, beforeAll, describe, expect, it } = require('vitest');
const app = require('../src/app');
const { prisma } = require('../src/config/prisma');

const suffix = `${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
const createdUserIds = [];
let organizerToken, otherOrganizerToken, participantToken, secondParticipantToken;
let event, participant;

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

function ticketBody(name, overrides = {}) {
  return {
    eventId: event.id,
    ticketName: name,
    ticketDescription: 'Ticket management integration check.',
    ticketType: 'PAID',
    ticketPrice: 200,
    totalQuantity: 8,
    maxPerParticipant: 3,
    salesStartDate: new Date(Date.now() - 86_400_000).toISOString(),
    salesEndDate: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    status: 'ACTIVE',
    ...overrides,
  };
}

async function createTicket(name, overrides = {}) {
  const response = await request(app).post('/api/tickets').set('Authorization', `Bearer ${organizerToken}`).send(ticketBody(name, overrides));
  expect(response.status).toBe(201);
  return response.body.data.ticket;
}

beforeAll(async () => {
  ({ token: organizerToken } = await createUser('ORGANIZER', 'Tickets Organizer'));
  ({ token: otherOrganizerToken } = await createUser('ORGANIZER', 'Tickets Other Organizer'));
  ({ user: participant, token: participantToken } = await createUser('PARTICIPANT', 'Tickets Participant'));
  ({ token: secondParticipantToken } = await createUser('PARTICIPANT', 'Tickets Second Participant'));

  const starts = Date.now() + 3 * 86_400_000;
  const response = await request(app).post('/api/events').set('Authorization', `Bearer ${organizerToken}`).send({
    title: `Ticket management ${suffix}`, description: 'Ticket management integration event.',
    eventDate: new Date(starts).toISOString(), endAt: new Date(starts + 3_600_000).toISOString(),
    registrationDeadline: new Date(starts - 3_600_000).toISOString(), location: 'Test city', capacity: 12,
  });
  expect(response.status).toBe(201);
  event = response.body.data.event;
});

afterAll(async () => {
  const ids = createdUserIds.filter(Boolean);
  if (!ids.length) return prisma.$disconnect();
  await prisma.digitalTicket.deleteMany({ where: { registration: { event: { organizerId: { in: ids } } } } });
  await prisma.registration.deleteMany({ where: { event: { organizerId: { in: ids } } } });
  await prisma.order.deleteMany({ where: { event: { organizerId: { in: ids } } } });
  await prisma.ticketCategory.deleteMany({ where: { event: { organizerId: { in: ids } } } });
  await prisma.activityLog.deleteMany({ where: { adminId: { in: ids } } });
  await prisma.event.deleteMany({ where: { organizerId: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
  await prisma.$disconnect();
});

describe('ticket type management', () => {
  it('creates all twelve fields through POST /api/tickets and persists them', async () => {
    const ticket = await createTicket(`Paid category ${suffix}`, {
      earlyBirdDiscount: 10, earlyBirdEndDate: '2026-12-10T18:00', groupDiscount: 15,
    });
    expect(ticket).toMatchObject({
      ticketName: `Paid category ${suffix}`, ticketType: 'PAID', totalQuantity: 8,
      maxPerParticipant: 3, earlyBirdDiscount: 10, groupDiscount: 15, status: 'ACTIVE',
    });
    expect(Number(ticket.earlyBirdPrice)).toBe(180);
    expect(Number(ticket.groupPrice)).toBe(170);

    const stored = await prisma.ticketCategory.findUnique({ where: { id: ticket.id } });
    expect(stored).toMatchObject({ name: ticket.ticketName, quantity: 8, maxPerOrder: 3, status: 'ACTIVE' });
  });

  it('lists tickets by event UUID through both public aliases and the detail route', async () => {
    const ticket = await createTicket(`Listed category ${suffix}`);
    for (const path of [`/api/tickets/events/${event.id}`, `/api/tickets/event/${event.id}`]) {
      const response = await request(app).get(path);
      expect(response.status).toBe(200);
      expect(response.body.data.tickets.map((row) => row.id)).toContain(ticket.id);
    }
    const owned = await request(app).get(`/api/tickets/organizer/events/${event.id}`).set('Authorization', `Bearer ${organizerToken}`);
    expect(owned.status).toBe(200);
    const detail = await request(app).get(`/api/tickets/${ticket.id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.ticket).toMatchObject({ id: ticket.id, ticketName: ticket.ticketName });
  });

  it('updates a ticket through PUT /api/tickets/:id and persists the change', async () => {
    const ticket = await createTicket(`Editable category ${suffix}`);
    const response = await request(app).put(`/api/tickets/${ticket.id}`)
      .set('Authorization', `Bearer ${organizerToken}`)
      .send(ticketBody(`Editable category ${suffix}`, { ticketPrice: 250, totalQuantity: 10, maxPerParticipant: 4 }));
    expect(response.status).toBe(200);
    expect(Number(response.body.data.ticket.price)).toBe(250);
    const stored = await prisma.ticketCategory.findUnique({ where: { id: ticket.id } });
    expect(stored.quantity).toBe(10);
    expect(stored.maxPerOrder).toBe(4);
  });

  it('toggles status through PATCH and hides inactive categories from the public catalog', async () => {
    const ticket = await createTicket(`Status category ${suffix}`);
    const off = await request(app).patch(`/api/tickets/${ticket.id}/status`)
      .set('Authorization', `Bearer ${organizerToken}`).send({ status: 'INACTIVE' });
    expect(off.status).toBe(200);
    expect(off.body.data.ticket.status).toBe('DISABLED');
    const publicList = await request(app).get(`/api/tickets/events/${event.id}`);
    expect(publicList.body.data.tickets.map((row) => row.id)).not.toContain(ticket.id);
    const on = await request(app).patch(`/api/tickets/${ticket.id}/status`)
      .set('Authorization', `Bearer ${organizerToken}`).send({ status: 'ACTIVE' });
    expect(on.body.data.ticket.status).toBe('ACTIVE');
  });

  it('deletes an unused ticket through DELETE /api/tickets/:id', async () => {
    const ticket = await createTicket(`Disposable category ${suffix}`);
    const response = await request(app).delete(`/api/tickets/${ticket.id}`).set('Authorization', `Bearer ${organizerToken}`);
    expect(response.status).toBe(200);
    expect(await prisma.ticketCategory.findUnique({ where: { id: ticket.id } })).toBeNull();
  });

  it('rejects duplicate names for the same event', async () => {
    const ticket = await createTicket(`Unique category ${suffix}`);
    const response = await request(app).post('/api/tickets').set('Authorization', `Bearer ${organizerToken}`)
      .send(ticketBody(`UNIQUE CATEGORY ${suffix}`));
    expect(response.status).toBe(409);
    expect(await prisma.ticketCategory.count({ where: { eventId: event.id, name: ticket.ticketName } })).toBe(1);
  });

  it.each([
    ['free ticket with a price', { ticketType: 'FREE', ticketPrice: 20 }, 'free tickets must be zero'],
    ['paid ticket with zero price', { ticketPrice: 0 }, 'paid ticket must have a positive price'],
    ['zero quantity', { totalQuantity: 0 }, 'Total quantity'],
    ['max per participant above quantity', { totalQuantity: 2, maxPerParticipant: 5 }, 'Maximum tickets per participant cannot exceed the total quantity'],
    ['sales end before start', { salesStartDate: '2026-12-20T09:00', salesEndDate: '2026-12-10T09:00' }, 'Sales end date must be after the sales start date'],
    ['discount outside range', { earlyBirdDiscount: 150 }, 'discount'],
    ['early bird outside sales period', { earlyBirdDiscount: 10, earlyBirdEndDate: '2027-01-10T09:00' }, 'inside the ticket sales period'],
  ])('rejects %s', async (_label, overrides, message) => {
    const response = await request(app).post('/api/tickets').set('Authorization', `Bearer ${organizerToken}`)
      .send(ticketBody(`Invalid ${crypto.randomBytes(4).toString('hex')}`, overrides));
    expect(response.status).toBe(400);
    expect(String(response.body.message).toLowerCase()).toContain(message.toLowerCase());
  });

  it('blocks organizers who do not own the event and participants', async () => {
    const ticket = await createTicket(`Guarded category ${suffix}`);
    const otherUpdate = await request(app).put(`/api/tickets/${ticket.id}`)
      .set('Authorization', `Bearer ${otherOrganizerToken}`).send(ticketBody('Hijacked category'));
    expect(otherUpdate.status).toBe(404);
    const participantCreate = await request(app).post('/api/tickets')
      .set('Authorization', `Bearer ${participantToken}`).send(ticketBody('Participant category'));
    expect(participantCreate.status).toBe(403);
    const participantDelete = await request(app).delete(`/api/tickets/${ticket.id}`)
      .set('Authorization', `Bearer ${participantToken}`);
    expect(participantDelete.status).toBe(403);
  });

  it('blocks sales outside the configured window at checkout', async () => {
    const ticket = await createTicket(`Closed category ${suffix}`, {
      ticketType: 'FREE', ticketPrice: 0,
      salesStartDate: '2020-01-01T09:00', salesEndDate: '2020-01-02T09:00',
    });
    const response = await request(app).post('/api/payments/orders').set('Authorization', `Bearer ${participantToken}`).send({
      eventId: event.id, ticketCategoryId: ticket.id, quantity: 1, idempotencyKey: `closed_${suffix}`,
    });
    expect(response.status).toBe(409);
    expect(response.body.message).toContain('sales have ended');
  });

  it('creates a registration, decrements availability and protects used categories', async () => {
    const ticket = await createTicket(`Free checkout category ${suffix}`, {
      ticketType: 'FREE', ticketPrice: 0, totalQuantity: 2, maxPerParticipant: 2,
    });
    const checkout = await request(app).post('/api/payments/orders').set('Authorization', `Bearer ${participantToken}`).send({
      eventId: event.id, ticketCategoryId: ticket.id, quantity: 2, idempotencyKey: `checkout_${suffix}`,
    });
    expect(checkout.status).toBe(201);
    expect(Number(checkout.body.data.order.total)).toBe(0);

    const after = await request(app).get(`/api/tickets/${ticket.id}`).set('Authorization', `Bearer ${participantToken}`);
    expect(after.body.data.ticket).toMatchObject({ sold: 2, soldQuantity: 2, available: 0 });

    const deleteUsed = await request(app).delete(`/api/tickets/${ticket.id}`).set('Authorization', `Bearer ${organizerToken}`);
    expect(deleteUsed.status).toBe(409);
    const reduceBelowSold = await request(app).put(`/api/tickets/${ticket.id}`)
      .set('Authorization', `Bearer ${organizerToken}`)
      .send(ticketBody(`Free checkout category ${suffix}`, { ticketType: 'FREE', ticketPrice: 0, totalQuantity: 1, maxPerParticipant: 1 }));
    expect(reduceBelowSold.status).toBe(409);
  });

  it('prevents two concurrent participants from taking the last seat', async () => {
    const ticket = await createTicket(`Race category ${suffix}`, {
      ticketType: 'FREE', ticketPrice: 0, totalQuantity: 1, maxPerParticipant: 1,
    });
    const racerOne = await createUser('PARTICIPANT', `Race One ${suffix.slice(0, 4)}`);
    const racerTwo = await createUser('PARTICIPANT', `Race Two ${suffix.slice(0, 4)}`);
    const orders = await Promise.allSettled([
      request(app).post('/api/payments/orders').set('Authorization', `Bearer ${racerOne.token}`).send({
        eventId: event.id, ticketCategoryId: ticket.id, quantity: 1, idempotencyKey: `race_a_${suffix}`,
      }),
      request(app).post('/api/payments/orders').set('Authorization', `Bearer ${racerTwo.token}`).send({
        eventId: event.id, ticketCategoryId: ticket.id, quantity: 1, idempotencyKey: `race_b_${suffix}`,
      }),
    ]);
    const statuses = orders.map((result) => (result.status === 'fulfilled' ? result.value.status : 500));
    expect(statuses.filter((status) => status === 201)).toHaveLength(1);
    expect(statuses.filter((status) => status === 409)).toHaveLength(1);

    const after = await prisma.ticketCategory.findUnique({ where: { id: ticket.id } });
    expect(after.quantity).toBe(1);
    const seats = await prisma.registration.aggregate({ where: { ticketCategoryId: ticket.id }, _sum: { quantity: true } });
    expect(seats._sum.quantity).toBe(1);
  });
});
