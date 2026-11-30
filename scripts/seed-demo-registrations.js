'use strict';

/*
 * Controlled demo dataset for manager walkthroughs.
 *
 * Everything is created through the real application APIs:
 *   signup -> organizer login -> event -> free ticket category -> checkout.
 * No Prisma writes, no random UUIDs, no invented gateway payment IDs.
 * Free ticket orders are confirmed by the application's own fulfillment
 * transaction, so registrations are REGISTERED / NOT_REQUIRED with real
 * registration numbers, order references and digital tickets.
 *
 * All identities and the event are explicitly labelled DEMO and use the
 * reserved .demo email domain. They must never be presented as real customers
 * or as gateway-paid transactions.
 *
 * Usage: npm run db:seed:demo-registrations
 * Optional: DEMO_SEED_COUNT=10 (default 10)
 */

require('dotenv').config();

const count = Math.min(50, Math.max(1, Number(process.env.DEMO_SEED_COUNT) || 10));
const apiUrl = (process.env.DEMO_API_URL || process.env.VITE_API_URL || 'http://localhost:8080/api')
  .replace('localhost', '127.0.0.1')
  .replace(/\/$/, '');

const DEMO_PASSWORD = 'DemoParticipant@2026';
const EVENT_TITLE = 'DEMO: Eventora Registration Walkthrough';
const TICKET_CODE = 'DEMOFREE';

async function request(path, { method = 'GET', body, token } = {}) {
  let response;
  try {
    response = await fetch(`${apiUrl}${path}`, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  } catch (error) {
    throw new Error(`Cannot reach ${apiUrl}${path}: ${error.message}`);
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.success === false) {
    const error = new Error(payload.message || `Request failed with HTTP ${response.status}`);
    error.status = response.status;
    error.code = payload.code;
    throw error;
  }
  return payload.data ?? payload;
}

const iso = (days) => new Date(Date.now() + days * 86_400_000).toISOString();

async function login(email, password) {
  const data = await request('/auth/login', { method: 'POST', body: { email, password } });
  return data.token;
}

async function findOrCreateEvent(token) {
  const found = await request(`/events?q=${encodeURIComponent(EVENT_TITLE)}&limit=50`);
  const existing = (found.events || []).find(
    (event) => event.title === EVENT_TITLE && new Date(event.registrationDeadline) > new Date(),
  );
  if (existing) {
    console.log(`Reusing demo event ${existing.id} (${existing.title}).`);
    return existing;
  }

  const created = await request('/events', {
    method: 'POST',
    token,
    body: {
      title: EVENT_TITLE,
      description: 'Clearly labelled demo event used to verify registration, ticketing, payment and dashboard workflows. Not a real public event.',
      eventDate: iso(30),
      endAt: iso(31),
      registrationDeadline: iso(29),
      location: 'Eventora Demo Hall, Pune',
      venueName: 'Eventora Demo Hall',
      city: 'Pune',
      eventType: 'Workshop',
      capacity: 100,
      collectMoney: false,
      amountPerPerson: 0,
      reminderEnabled: false,
    },
  });
  const event = created.event || created;
  console.log(`Created demo event ${event.id} (${event.title}).`);
  return event;
}

async function findOrCreateTicket(token, eventId) {
  const { tickets = [] } = await request(`/tickets/events/${eventId}`);
  const existing = tickets.find((ticket) => ticket.code === TICKET_CODE);
  if (existing) return existing;

  const created = await request(`/tickets/organizer/events/${eventId}`, {
    method: 'POST',
    token,
    body: {
      name: 'Demo Free Pass',
      code: TICKET_CODE,
      description: 'Demo ticket category for the Eventora walkthrough. No payment is collected.',
      kind: 'FREE',
      price: 0,
      quantity: 100,
      maxPerOrder: 1,
      status: 'ACTIVE',
    },
  });
  return created.ticket;
}

async function findOrCreateParticipant(index) {
  const email = `demo.participant.${String(index).padStart(2, '0')}@eventora.demo`;
  const credentials = { email, password: DEMO_PASSWORD };

  try {
    await request('/auth/register', { method: 'POST', body: { ...credentials, name: `Demo Participant ${index}` } });
  } catch (error) {
    if (error.status !== 409) throw error;
  }
  return { email, token: await login(email, DEMO_PASSWORD), index };
}

async function main() {
  if (process.env.NODE_ENV === 'production'
    && String(process.env.ALLOW_TEST_DATA || '').toLowerCase() !== 'true') {
    console.log('Demo-registration seed skipped: set ALLOW_TEST_DATA=true to create demo records in production.');
    return;
  }
  if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD) {
    throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD are required to own the demo event. Set them in .env.');
  }

  const organizerToken = await login(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);
  const event = await findOrCreateEvent(organizerToken);
  const ticket = await findOrCreateTicket(organizerToken, event.id);
  const results = [];

  for (let index = 1; index <= count; index += 1) {
    const participant = await findOrCreateParticipant(index);
    const { registrations = [] } = await request('/registrations/my?limit=100', { token: participant.token });
    const existing = registrations.find(
      (row) => row.eventId === event.id && row.status === 'REGISTERED' && row.paymentStatus === 'NOT_REQUIRED',
    );

    if (existing) {
      const [{ orders = [] }, { tickets = [] }] = await Promise.all([
        request('/payments/orders?limit=100', { token: participant.token }),
        request('/payments/tickets', { token: participant.token }),
      ]);
      // The participant order view exposes the order id, not the registration
      // number; registrations carry orderId, so join on that stable reference.
      const linkedOrder = orders.find((order) => order.id === existing.orderId);
      results.push({
        registration: existing,
        order: linkedOrder || null,
        tickets: tickets.filter((ticket) => ticket.registrationId === existing.id),
        email: participant.email,
        reused: true,
      });
      console.log(`[${index}/${count}] Reused confirmed registration ${existing.registrationNumber}.`);
      continue;
    }

    const order = await request('/payments/orders', {
      method: 'POST',
      token: participant.token,
      body: {
        eventId: event.id,
        ticketCategoryId: ticket.id,
        quantity: 1,
        idempotencyKey: `demo-walkthrough-${event.id.slice(0, 8)}-${index}`,
        firstName: 'Demo',
        lastName: `Participant ${index}`,
        email: participant.email,
        country: 'IN',
        mobile: `98765000${String(index).padStart(2, '0')}`,
        organization: 'Eventora Demo Cohort',
        designation: 'Demo attendee',
      },
    });

    const registration = (order.registrations || [])[0] || (order.freeResult?.registrations || [])[0];
    const confirmedOrder = order.order || order.freeResult?.order;
    // The checkout confirmation view intentionally exposes only the fields a
    // participant needs (no internal status). Status is verified later through
    // the organizer attendee API alongside the persisted database record.
    if (!registration || registration.paymentStatus !== 'NOT_REQUIRED' || !registration.confirmedAt
      || confirmedOrder?.status !== 'PAID') {
      throw new Error(`Checkout did not confirm a successful registration for demo participant ${index}.`);
    }
    results.push({ registration, order: confirmedOrder, tickets: order.tickets || [], email: participant.email, reused: false });
    console.log(`[${index}/${count}] Confirmed ${registration.registrationNumber} via ${confirmedOrder.orderNumber}.`);
  }

  const { registrations: owned = [] } = await request(
    `/events/${event.id}/registrations?status=REGISTERED&limit=100`,
    { token: organizerToken },
  );
  const confirmed = owned.filter(
    (row) => row.status === 'REGISTERED' && row.paymentStatus === 'NOT_REQUIRED' && row.ticketCategoryId === ticket.id,
  );

  if (confirmed.length < count) {
    throw new Error(`API verification found ${confirmed.length} confirmed demo registrations; expected ${count}.`);
  }

  const dashboard = await request('/organizer/dashboard', { token: organizerToken });
  console.log('\nConfirmed demo registrations (retrieved through the organizer API):');
  const byEmail = new Map(results.map((result) => [result.email, result]));
  console.table(confirmed.slice(0, count).map((row, index) => {
    const result = byEmail.get(row.emailSnapshot) || {};
    return {
      '#': index + 1,
      registrationNumber: row.registrationNumber,
      participant: row.participant?.name || row.emailSnapshot,
      event: event.title,
      status: row.status,
      paymentStatus: row.paymentStatus,
      orderNumber: result.order?.orderNumber || 'see /payments/orders',
      amount: result.order?.total ?? 0,
      currency: result.order?.currency || 'INR',
      tickets: result.tickets?.length ?? 'see /payments/tickets',
      registeredAt: row.registeredAt,
    };
  }));
  console.log(`Organizer dashboard reports ${dashboard.totalRegistrations} active seats across ${dashboard.totalEvents} events.`);
  console.log('All records are labelled DEMO and were created through real APIs. No gateway transaction was fabricated.');
}

main().catch((error) => {
  console.error(`Demo seeding failed: ${error.message}`);
  process.exitCode = 1;
});
