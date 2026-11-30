require('../src/config/env');
const crypto = require('node:crypto');
const request = require('supertest');
const app = require('../src/app');
const { prisma } = require('../src/config/prisma');
const gateway = require('../src/config/gateway');
const paymentService = require('../src/services/paymentService');
const fulfillment = require('../src/services/orderFulfillmentService');
const { toMinorUnits } = require('../src/utils/money');
const artifacts = require('../src/utils/ticketArtifacts');

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const createdUserIds = [];
let organizer, participant, organizerToken, token;

async function createUser(role, label) {
  const email = `${label.toLowerCase().replace(/[^a-z0-9]+/g, '')}-${suffix}@example.test`;
  const created = await request(app).post('/api/auth/register').send({ name: label, email, password: 'StrongPass123!' });
  if (created.status !== 201) throw new Error(JSON.stringify(created.body));
  const user = created.body.data.user;
  createdUserIds.push(user.id);
  await prisma.user.update({ where: { id: user.id }, data: { role, mobile: '9876543210', isActive: true } });
  const login = await request(app).post('/api/auth/login').send({ email, password: 'StrongPass123!' });
  return { user, token: login.body.data.token };
}

async function makeEvent(title) {
  const startsAt = Date.now() + 3 * 86_400_000;
  const response = await request(app).post('/api/events').set('Authorization', `Bearer ${organizerToken}`).send({
    title, description: 'Payment flow integration event.', eventDate: new Date(startsAt).toISOString(),
    endAt: new Date(startsAt + 3_600_000).toISOString(), registrationDeadline: new Date(startsAt - 3_600_000).toISOString(),
    location: 'Test city', capacity: 6,
  });
  expect(response.status).toBe(201);
  return response.body.data.event;
}

async function makeTicket(event, name, code, price = 100) {
  const created = await request(app).post(`/api/tickets/organizer/events/${event.id}`)
    .set('Authorization', `Bearer ${organizerToken}`)
    .send({ name, code, kind: price > 0 ? 'STANDARD' : 'FREE', price, quantity: 100, status: 'ACTIVE' });
  expect(created.status).toBe(201);
  return created.body.data.ticket;
}

// Local pending state only: this helper never calls the gateway or confirms a
// payment. It exists to exercise the trusted transitions around callbacks.
async function makeManualOrder(event, ticketCategoryId, options = {}) {
  const {
    status = 'PENDING', quantity = 1, total = 100, currency = 'INR',
    gatewayOrderId = `order_test_${crypto.randomBytes(6).toString('hex')}`,
  } = options;
  const order = await prisma.order.create({ data: {
    orderNumber: `ORD-${crypto.randomBytes(5).toString('hex')}`,
    participantId: participant.id,
    eventId: event.id,
    ticketCategoryId,
    quantity,
    subtotal: total,
    discount: 0,
    tax: 0,
    total,
    currency,
    status,
    gatewayOrderId,
    expiresAt: new Date(Date.now() + 600_000),
    gatewayProvider: 'razorpay',
  } });
  const registration = await prisma.registration.create({ data: {
    eventId: event.id,
    participantId: participant.id,
    orderId: order.id,
    ticketCategoryId,
    firstName: 'Payment',
    lastName: 'Tester',
    emailSnapshot: participant.email,
    mobile: '9876543210',
    status: 'REGISTERED',
    paymentStatus: total > 0 ? 'PENDING' : 'NOT_REQUIRED',
  } });
  return { order, registration };
}

beforeAll(async () => {
  ({ user: organizer, token: organizerToken } = await createUser('ORGANIZER', 'Payment Organizer'));
  ({ user: participant, token } = await createUser('PARTICIPANT', 'Payment Participant'));
});

afterEach(() => vi.restoreAllMocks());

afterAll(async () => {
  const ids = createdUserIds.filter(Boolean);
  if (!ids.length) return prisma.$disconnect();
  await prisma.webhookEvent.deleteMany({ where: { eventId: { contains: suffix } } });
  await prisma.refund.deleteMany({ where: { order: { participantId: { in: ids } } } });
  await prisma.payment.deleteMany({ where: { order: { participantId: { in: ids } } } });
  await prisma.paymentDocument.deleteMany({ where: { order: { participantId: { in: ids } } } });
  await prisma.order.deleteMany({ where: { participantId: { in: ids } } });
  await prisma.registration.deleteMany({ where: { participantId: { in: ids } } });
  await prisma.activityLog.deleteMany({ where: { adminId: { in: ids } } });
  await prisma.event.deleteMany({ where: { organizerId: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
  await prisma.$disconnect();
});

describe('payment security primitives', () => {
  it('converts currency amounts to integer minor units', () => {
    expect(toMinorUnits('123.45')).toBe(12345);
    expect(toMinorUnits(0)).toBe(0);
    expect(() => toMinorUnits(-1)).toThrow();
  });

  it('signs and verifies QR tokens but rejects tampering', () => {
    const payload = { ticketId: crypto.randomUUID(), nonce: 'abc' };
    const token = artifacts.sign(payload);
    expect(artifacts.verify(token)).toEqual(payload);
    expect(artifacts.verify(`${token}tampered`)).toBeNull();
    expect(artifacts.verify('not-a-token')).toBeNull();
  });

  it('rejects checkout and webhook signatures that are not HMAC-authentic', () => {
    expect(gateway.verifyPaymentSignature({ orderId: 'order_1', paymentId: 'pay_1', signature: 'deadbeef' })).toBe(false);
    expect(gateway.verifyWebhookSignature('{"event":"ping"}', 'deadbeef')).toBe(false);
    expect(gateway.publicConfig()).not.toHaveProperty('keySecret');
    expect(gateway.publicConfig()).not.toHaveProperty('webhookSecret');
  });
});

describe('ticket checkout and trusted confirmation', () => {
  it('confirms free tickets, issues one QR ticket per seat, and blocks the legacy direct-registration shortcut', async () => {
    const event = await makeEvent('Free ticket checkout scenario');
    const created = await request(app).post(`/api/tickets/organizer/events/${event.id}`)
      .set('Authorization', `Bearer ${organizerToken}`)
      .send({ name: 'Free entry', code: `FREE${suffix.slice(0, 5).toUpperCase()}`, kind: 'FREE', price: 0, quantity: 100, status: 'ACTIVE' });
    expect(created.status).toBe(201);

    const direct = await request(app).post(`/api/registrations/${event.id}`).set('Authorization', `Bearer ${token}`);
    expect(direct.status).toBe(409);

    const checkout = await request(app).post('/api/payments/orders').set('Authorization', `Bearer ${token}`).send({
      eventId: event.id, ticketCategoryId: created.body.data.ticket.id, quantity: 2,
      firstName: 'Payment', lastName: 'Tester', email: participant.email, mobile: '9876543210',
      idempotencyKey: `free-${suffix}`,
    });
    expect(checkout.status).toBe(201);
    expect(checkout.body.data.order.status).toBe('PAID');
    expect(checkout.body.data.checkout).toBeNull();

    const order = await prisma.order.findUnique({ where: { id: checkout.body.data.order.id }, include: { registrations: { include: { digitalTickets: true } } } });
    expect(order.status).toBe('PAID');
    expect(order.registrations).toHaveLength(1);
    expect(order.registrations[0].paymentStatus).toBe('NOT_REQUIRED');
    expect(order.registrations[0].digitalTickets).toHaveLength(2);
    expect(new Set(order.registrations[0].digitalTickets.map((ticket) => ticket.seatNumber))).toEqual(new Set([1, 2]));

    const mine = await request(app).get('/api/payments/tickets').set('Authorization', `Bearer ${token}`);
    expect(mine.status).toBe(200);
    expect(mine.body.data.tickets.filter((item) => order.registrations[0].digitalTickets.some((ticket) => ticket.id === item.id))).toHaveLength(2);

    const again = await request(app).post('/api/payments/orders').set('Authorization', `Bearer ${token}`).send({
      eventId: event.id, ticketCategoryId: created.body.data.ticket.id, quantity: 2,
      firstName: 'Payment', lastName: 'Tester', email: participant.email, mobile: '9876543210',
      idempotencyKey: `free-${suffix}`,
    });
    expect(again.body.data.order.id).toBe(order.id);
    expect(await prisma.registration.count({ where: { orderId: order.id } })).toBe(1);
    expect(await prisma.digitalTicket.count({ where: { registrationId: order.registrations[0].id } })).toBe(2);
  });

  it('does not confirm a paid order from a forged checkout callback', async () => {
    const event = await makeEvent('Paid ticket gating scenario');
    const created = await request(app).post(`/api/tickets/organizer/events/${event.id}`)
      .set('Authorization', `Bearer ${organizerToken}`)
      .send({ name: 'Paid entry', code: `PAID${suffix.slice(0, 5).toUpperCase()}`, kind: 'STANDARD', price: 250, quantity: 100 });
    expect(created.status).toBe(201);

    // Simulate only the local pending state. No payment provider call is made:
    // a callback without a valid HMAC must be rejected before confirmation.
    const gatewayOrderId = `order_test_${suffix}`;
    const order = await prisma.order.create({ data: {
      orderNumber: `ORD-${suffix}`,
      participantId: participant.id,
      eventId: event.id,
      ticketCategoryId: created.body.data.ticket.id,
      quantity: 1,
      subtotal: 250,
      discount: 0,
      tax: 0,
      total: 250,
      currency: 'INR',
      status: 'CREATED',
      gatewayOrderId,
      expiresAt: new Date(Date.now() + 600_000),
      gatewayProvider: 'razorpay',
    } });
    await prisma.registration.create({ data: {
      eventId: event.id,
      participantId: participant.id,
      orderId: order.id,
      firstName: 'Payment',
      lastName: 'Tester',
      emailSnapshot: participant.email,
      mobile: '9876543210',
      status: 'REGISTERED',
      paymentStatus: 'PENDING',
    } });

    const forged = await request(app).post('/api/payments/verify').set('Authorization', `Bearer ${token}`).send({
      orderId: order.id,
      razorpayOrderId: gatewayOrderId,
      razorpayPaymentId: 'pay_forged',
      razorpaySignature: 'a'.repeat(64),
    });
    expect(forged.status).toBe(400);
    const unchanged = await prisma.order.findUnique({ where: { id: order.id }, include: { registrations: true } });
    expect(unchanged.status).toBe('CREATED');
    expect(unchanged.registrations[0].paymentStatus).toBe('PENDING');
    expect(await prisma.digitalTicket.count({ where: { registrationId: unchanged.registrations[0].id } })).toBe(0);
  });

  it('does not let another participant fail or cancel someone else’s order', async () => {
    const other = await createUser('PARTICIPANT', 'Other Participant');
    const event = await makeEvent('Payment ownership scenario');
    const created = await request(app).post(`/api/tickets/organizer/events/${event.id}`)
      .set('Authorization', `Bearer ${organizerToken}`)
      .send({ name: 'Ownership ticket', code: `OWN${suffix.slice(0, 4).toUpperCase()}`, kind: 'STANDARD', price: 100, quantity: 100 });
    expect(created.status).toBe(201);

    const order = await prisma.order.create({ data: {
      orderNumber: `ORD-OWN-${suffix}`,
      participantId: participant.id,
      eventId: event.id,
      ticketCategoryId: created.body.data.ticket.id,
      quantity: 1,
      subtotal: 100,
      discount: 0,
      tax: 0,
      total: 100,
      currency: 'INR',
      status: 'PENDING',
      expiresAt: new Date(Date.now() + 600_000),
      gatewayProvider: 'razorpay',
    } });

    const foreignFailure = await request(app).post(`/api/payments/${order.id}/failure`)
      .set('Authorization', `Bearer ${other.token}`)
      .send({ reason: 'I do not own this order' });
    expect(foreignFailure.status).toBe(404);
    const foreignCancel = await request(app).post(`/api/payments/${order.id}/cancel`).set('Authorization', `Bearer ${other.token}`);
    expect(foreignCancel.status).toBe(404);
    expect((await prisma.order.findUnique({ where: { id: order.id } })).status).toBe('PENDING');

    const ownerFailure = await request(app).post(`/api/payments/${order.id}/failure`)
      .set('Authorization', `Bearer ${token}`)
      .send({ reason: 'Checkout was closed' });
    expect(ownerFailure.status).toBe(200);
    expect((await prisma.order.findUnique({ where: { id: order.id } })).status).toBe('FAILED');

    await prisma.order.deleteMany({ where: { id: order.id } });
    await prisma.user.deleteMany({ where: { id: other.user.id } });
  });
});

describe('webhook resilience and provider guards', () => {
  it('processes a signed captured webhook once even when replayed', async () => {
    const event = await makeEvent('Webhook replay scenario');
    const category = await makeTicket(event, 'Webhook ticket', `WEB${suffix.slice(0, 5).toUpperCase()}`);
    const gatewayOrderId = `order_webhook_${suffix}`;
    const { order, registration } = await makeManualOrder(event, category.id, { gatewayOrderId });
    const providerPayment = {
      id: `pay_webhook_${suffix}`,
      order_id: gatewayOrderId,
      status: 'captured',
      amount: 10000,
      currency: 'INR',
      method: 'upi',
    };
    vi.spyOn(gateway, 'verifyWebhookSignature').mockReturnValue(true);
    vi.spyOn(gateway, 'fetchPayment').mockResolvedValue(providerPayment);
    const raw = Buffer.from(JSON.stringify({
      event: 'payment.captured',
      payload: { payment: { entity: providerPayment } },
    }));

    const first = await paymentService.processWebhook(raw, 'signature');
    expect(first).toMatchObject({ ignored: false, eventType: 'payment.captured' });
    expect((await prisma.order.findUnique({ where: { id: order.id } })).status).toBe('PAID');
    expect(await prisma.digitalTicket.count({ where: { registrationId: registration.id } })).toBe(1);

    // Replaying the signed body with a different provider event header must not
    // issue a second ticket or record a second payment.
    const replay = await paymentService.processWebhook(raw, 'a-different-event-id-header');
    expect(replay).toMatchObject({ ignored: true });
    expect(gateway.fetchPayment).toHaveBeenCalledTimes(1);
    expect(await prisma.payment.count({ where: { orderId: order.id } })).toBe(1);
    expect(await prisma.digitalTicket.count({ where: { registrationId: registration.id } })).toBe(1);
    const webhookRow = await prisma.webhookEvent.findFirst({ where: { eventId: { contains: providerPayment.id } } });
    expect(webhookRow.status).toBe('PROCESSED');
  });

  it('retries an ignored webhook when the matching order appears later', async () => {
    const gatewayOrderId = `order_retry_${suffix}`;
    const paymentId = `pay_retry_${suffix}`;
    const raw = Buffer.from(JSON.stringify({
      event: 'payment.failed',
      payload: { payment: { entity: {
        id: paymentId,
        order_id: gatewayOrderId,
        error_code: 'BAD_CARD',
        error_description: 'Card declined',
      } } },
    }));
    vi.spyOn(gateway, 'verifyWebhookSignature').mockReturnValue(true);

    const early = await paymentService.processWebhook(raw, 'signature');
    expect(early).toMatchObject({ ignored: true, eventType: 'payment.failed' });
    const webhookRow = await prisma.webhookEvent.findFirst({ where: { eventId: { contains: paymentId } } });
    expect(webhookRow.status).toBe('IGNORED');

    const event = await makeEvent('Webhook retry scenario');
    const category = await makeTicket(event, 'Retry ticket', `RTY${suffix.slice(0, 5).toUpperCase()}`);
    const { order } = await makeManualOrder(event, category.id, { gatewayOrderId });
    const retried = await paymentService.processWebhook(raw, 'signature');
    expect(retried).toMatchObject({ ignored: false, eventType: 'payment.failed' });
    expect((await prisma.order.findUnique({ where: { id: order.id } })).status).toBe('FAILED');
    expect((await prisma.webhookEvent.findUnique({ where: { eventId: webhookRow.eventId } })).status).toBe('PROCESSED');
  });

  it('rejects provider payments with a different currency or a refund', async () => {
    const event = await makeEvent('Currency guard scenario');
    const category = await makeTicket(event, 'Guarded ticket', `GRD${suffix.slice(0, 5).toUpperCase()}`);
    const { order } = await makeManualOrder(event, category.id);
    const valid = {
      id: `pay_guard_${suffix}`,
      order_id: order.gatewayOrderId,
      status: 'captured',
      amount: 10000,
      currency: 'INR',
    };

    await expect(fulfillment.confirmOrder(order.id, { gatewayPayment: { ...valid, currency: 'USD' } }))
      .rejects.toMatchObject({ status: 409 });
    await expect(fulfillment.confirmOrder(order.id, { gatewayPayment: { ...valid, amount_refunded: 10000 } }))
      .rejects.toMatchObject({ status: 409 });

    expect((await prisma.order.findUnique({ where: { id: order.id } })).status).toBe('PENDING');
    expect(await prisma.payment.count({ where: { orderId: order.id } })).toBe(0);
    expect(await prisma.digitalTicket.count({ where: { registration: { orderId: order.id } } })).toBe(0);
  });

  it('reserves pay-at-venue registrations when no online ticket categories exist', async () => {
    const event = await makeEvent('Pay at venue scenario');
    await prisma.event.update({
      where: { id: event.id },
      data: { collectMoney: true, amountPerPerson: 500 },
    });
    const direct = await request(app).post(`/api/registrations/${event.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ firstName: 'Venue', lastName: 'Tester', email: participant.email, mobile: '9876543210', quantity: 2 });
    expect(direct.status).toBe(201);
    expect(direct.body.data.registration).toMatchObject({
      status: 'REGISTERED',
      paymentStatus: 'PENDING',
      paymentMethod: 'AT_VENUE',
      quantity: 2,
    });
    expect(Number(direct.body.data.registration.totalAmount)).toBe(1000);
    expect(await prisma.registration.count({ where: { eventId: event.id, participantId: participant.id } })).toBe(1);
  });

  it('ignores a late failure callback for an already PAID order', async () => {
    const event = await makeEvent('Late failure scenario');
    const category = await makeTicket(event, 'Late failure ticket', `LATE${suffix.slice(0, 4).toUpperCase()}`);
    const { order } = await makeManualOrder(event, category.id, { status: 'PAID' });
    const response = await request(app).post(`/api/payments/${order.id}/failure`)
      .set('Authorization', `Bearer ${token}`)
      .send({ reason: 'Late failure callback' });
    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ ignored: true, status: 'PAID' });
    expect((await prisma.order.findUnique({ where: { id: order.id } })).status).toBe('PAID');
  });
});

describe('refund state integrity', () => {
  it('allows only one approval to reach the gateway for a refund', async () => {
    const event = await makeEvent('Refund race scenario');
    const category = await makeTicket(event, 'Refund ticket', `RFD${suffix.slice(0, 5).toUpperCase()}`);
    const { order, registration } = await makeManualOrder(event, category.id, { status: 'PAID' });
    await prisma.order.update({ where: { id: order.id }, data: { paidAt: new Date() } });
    await prisma.registration.update({
      where: { id: registration.id },
      data: { paymentStatus: 'PAID', confirmedAt: new Date() },
    });
    const payment = await prisma.payment.create({ data: {
      orderId: order.id,
      gatewayPaymentId: `pay_refund_${suffix}`,
      status: 'CAPTURED',
      amount: 100,
      currency: 'INR',
      method: 'UPI',
      paidAt: new Date(),
      verifiedAt: new Date(),
    } });
    const digitalTicket = await prisma.digitalTicket.create({ data: {
      registrationId: registration.id,
      seatNumber: 1,
      ticketNumber: `TKT-${suffix}`,
      qrToken: `qr-${suffix}`,
    } });
    const refund = await prisma.refund.create({ data: {
      paymentId: payment.id,
      orderId: order.id,
      amount: 100,
      reason: 'Duplicate charge',
      requestedById: participant.id,
      status: 'PENDING',
    } });
    vi.spyOn(gateway, 'createRefund').mockResolvedValue({ id: `rfnd_${suffix}` });

    const results = await Promise.allSettled([
      paymentService.processRefund(refund.id, organizer),
      paymentService.processRefund(refund.id, organizer),
    ]);
    const rejected = results.find((result) => result.status === 'rejected');
    expect(rejected?.reason).toMatchObject({ status: 409 });
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(gateway.createRefund).toHaveBeenCalledTimes(1);
    expect((await prisma.refund.findUnique({ where: { id: refund.id } })).status).toBe('PROCESSED');
    expect((await prisma.payment.findUnique({ where: { id: payment.id } })).status).toBe('REFUNDED');
    expect((await prisma.order.findUnique({ where: { id: order.id } })).status).toBe('REFUNDED');
    expect((await prisma.digitalTicket.findUnique({ where: { id: digitalTicket.id } })).status).toBe('CANCELLED');
  });
});
