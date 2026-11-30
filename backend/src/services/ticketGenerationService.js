'use strict';

const { prisma } = require('../config/prisma');
const { httpError } = require('../utils/httpError');
const { sign, verify, serial } = require('../utils/ticketArtifacts');

// One registration can cover several seats. Tickets are keyed by
// (registration, seat) so repeated fulfillment never duplicates a pass.
async function issueMany(client, registration, event, settings, quantity = 1) {
  const seats = Math.max(1, Number(quantity) || 1);
  const existing = await client.digitalTicket.findMany({ where: { registrationId: registration.id } });
  const bySeat = new Map(existing.map((ticket) => [ticket.seatNumber, ticket]));
  const prefix = settings?.ticketPrefix || 'TKT';
  const tickets = [];
  for (let seat = 1; seat <= seats; seat += 1) {
    if (bySeat.has(seat)) {
      const existing = bySeat.get(seat);
      // A cancelled registration can be re-activated from the event page.
      // Its original ticket numbers (and therefore QR signatures) stay stable.
      tickets.push(existing.status === 'CANCELLED'
        ? await client.digitalTicket.update({
            where: { id: existing.id },
            data: { status: 'VALID', checkedInAt: null, checkedInById: null },
          })
        : existing);
      continue;
    }
    let created = null;
    for (let attempt = 0; attempt < 4 && !created; attempt += 1) {
      const ticketNumber = serial(prefix);
      const qrToken = sign({
        v: 1,
        rid: registration.id,
        reg: registration.registrationNumber,
        t: ticketNumber,
        s: seat,
        q: seats,
        e: event?.id,
        o: registration.orderId,
        iat: Date.now(),
      });
      try {
        created = await client.digitalTicket.create({
          data: { registrationId: registration.id, seatNumber: seat, ticketNumber, qrToken },
        });
      } catch (error) {
        if (error?.code !== 'P2002' || attempt === 3) throw error;
      }
    }
    if (!created) throw httpError(500, 'Digital ticket could not be generated.');
    tickets.push(created);
  }
  return tickets;
}

async function issue(client, registration, event, settings) {
  const [ticket] = await issueMany(client, registration, event, settings, 1);
  return ticket;
}

async function mine(participantId) {
  const tickets = await prisma.digitalTicket.findMany({
    where: { registration: { participantId } },
    include: {
      registration: {
        include: {
          event: { select: { id: true, title: true, eventDate: true, venueName: true, location: true, address: true, city: true, description: true } },
          ticketCategory: { select: { name: true, kind: true } },
        },
      },
    },
    orderBy: { issuedAt: 'desc' },
  });
  return tickets.map((ticket) => ({
    ...ticket,
    event: ticket.registration.event,
    ticketType: ticket.registration.ticketCategory?.name || 'Standard',
    attendeeName: [ticket.registration.firstName, ticket.registration.lastName].filter(Boolean).join(' '),
    registrationNumber: ticket.registration.registrationNumber,
  }));
}

async function verifyForOrganizer(token, organizerId) {
  const payload = verify(token);
  if (!payload) throw httpError(400, 'This QR code is invalid.');
  const ticket = await prisma.digitalTicket.findUnique({
    where: { qrToken: token },
    include: {
      registration: {
        include: {
          event: { select: { id: true, title: true, organizerId: true, eventDate: true } },
          ticketCategory: { select: { name: true } },
          participant: { select: { name: true, email: true } },
        },
      },
    },
  });
  if (!ticket) throw httpError(404, 'Ticket not found.');
  if (ticket.registration.event.organizerId !== organizerId) throw httpError(404, 'Ticket not found.');
  if (ticket.status === 'CANCELLED' || ticket.registration.status === 'CANCELLED') {
    throw httpError(409, 'This ticket has been cancelled.');
  }
  if (ticket.status === 'CHECKED_IN') {
    return { valid: false, reason: 'ALREADY_CHECKED_IN', checkedInAt: ticket.checkedInAt, ticket: summarize(ticket) };
  }
  // Conditional claim makes simultaneous scans deterministic: exactly one
  // scanner checks the ticket in, the others see ALREADY_CHECKED_IN.
  const claimed = await prisma.digitalTicket.updateMany({
    where: { id: ticket.id, status: 'VALID' },
    data: { status: 'CHECKED_IN', checkedInAt: new Date(), checkedInById: organizerId },
  });
  if (!claimed.count) {
    const fresh = await prisma.digitalTicket.findUnique({ where: { id: ticket.id } });
    return {
      valid: false,
      reason: fresh?.status === 'CANCELLED' ? 'CANCELLED' : 'ALREADY_CHECKED_IN',
      checkedInAt: fresh?.checkedInAt,
      ticket: summarize({ ...ticket, ...fresh }),
    };
  }
  return { valid: true, reason: 'CHECKED_IN', ticket: summarize(ticket) };
}

function summarize(ticket) {
  return {
    id: ticket.id,
    ticketNumber: ticket.ticketNumber,
    status: ticket.status,
    registrationNumber: ticket.registration?.registrationNumber,
    attendeeName: [ticket.registration?.firstName, ticket.registration?.lastName].filter(Boolean).join(' '),
    eventTitle: ticket.registration?.event?.title,
    ticketType: ticket.registration?.ticketCategory?.name,
    checkedInAt: ticket.checkedInAt,
  };
}

module.exports = { issue, issueMany, mine, verifyForOrganizer, summarize };
