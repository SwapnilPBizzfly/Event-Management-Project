'use strict';

const { prisma } = require('../config/prisma');

// A single source of truth for how a participant can register. Prices and
// payment methods are derived from organizer configuration on the server and
// are never accepted from request bodies.
function planFor(event, activeTicketCount = 0) {
  const hasOnlineTickets = Number(activeTicketCount) > 0;
  const configuredAmount = Number(event?.amountPerPerson || 0);
  const ticketType = event?.ticketType || event?.eventTicket?.ticketType;
  const ticketPrice = event?.ticketPrice ?? event?.eventTicket?.price;
  const paidTicketMetadata = ticketType === 'PAID' || Number(ticketPrice || 0) > 0;

  if (hasOnlineTickets) {
    return {
      mode: 'ONLINE',
      requiresCheckout: true,
      payAtVenue: false,
      hasOnlineTickets: true,
      amountPerPerson: 0,
      message: 'Choose a ticket and complete online checkout.',
    };
  }
  // Explicit venue collection wins over generic event-ticket metadata: an
  // organizer can configure both in the wizard, and a configured venue amount
  // is still a legitimate direct reservation, not a free online purchase.
  if (event?.collectMoney || configuredAmount > 0) {
    if (!Number.isFinite(configuredAmount) || configuredAmount <= 0) {
      return {
        mode: 'UNAVAILABLE',
        requiresCheckout: false,
        payAtVenue: true,
        hasOnlineTickets: false,
        amountPerPerson: 0,
        message: 'The organizer has not set a valid amount for venue payment.',
      };
    }
    return {
      mode: 'AT_VENUE',
      requiresCheckout: false,
      payAtVenue: true,
      hasOnlineTickets: false,
      amountPerPerson: configuredAmount,
      message: 'Reserve your seat now and pay the organizer at the venue.',
    };
  }

  // The event wizard can mark an event as paid before ticket categories are
  // added. Never let that metadata become a free direct registration.
  if (paidTicketMetadata) {
    return {
      mode: 'ONLINE',
      requiresCheckout: true,
      payAtVenue: false,
      hasOnlineTickets: false,
      amountPerPerson: 0,
      message: 'This paid event needs an online ticket category before registration can open.',
    };
  }

  return {
    mode: 'FREE',
    requiresCheckout: false,
    payAtVenue: false,
    hasOnlineTickets: false,
    amountPerPerson: 0,
    message: 'Free registration — no payment is required.',
  };
}

async function load(eventId, client = prisma) {
  const event = await client.event.findUnique({
    where: { id: eventId },
    select: {
      collectMoney: true,
      amountPerPerson: true,
      eventTicket: { select: { ticketType: true, price: true } },
    },
  });
  if (!event) return null;
  const activeTickets = await client.ticketCategory.count({ where: { eventId, status: 'ACTIVE' } });
  return planFor(event, activeTickets);
}

module.exports = { planFor, load };
