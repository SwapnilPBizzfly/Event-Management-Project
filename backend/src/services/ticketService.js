'use strict';

const ticketRepository = require('../repositories/ticketRepository');
const eventRepository = require('../repositories/eventRepository');
const activityLogRepository = require('../repositories/activityLogRepository');
const { prisma } = require('../config/prisma');
const { computePrice } = require('./pricingService');
const { httpError } = require('../utils/httpError');

function toInput(value) {
  if (value === '' || value == null) return null;
  return value;
}

function normalize(input) {
  return {
    name: input.name,
    code: input.code,
    description: toInput(input.description) || null,
    kind: input.kind || 'STANDARD',
    price: input.price == null ? 0 : Number(input.price).toFixed(2),
    earlyBirdPrice: input.earlyBirdPrice == null ? null : Number(input.earlyBirdPrice).toFixed(2),
    earlyBirdEndsAt: input.earlyBirdEndsAt ? new Date(input.earlyBirdEndsAt) : null,
    groupMinQuantity: input.groupMinQuantity == null ? null : Number(input.groupMinQuantity),
    groupPrice: input.groupPrice == null ? null : Number(input.groupPrice).toFixed(2),
    quantity: input.quantity == null ? null : Number(input.quantity),
    maxPerOrder: Number(input.maxPerOrder || 10),
    salesStartAt: input.salesStartAt ? new Date(input.salesStartAt) : null,
    salesEndAt: input.salesEndAt ? new Date(input.salesEndAt) : null,
    status: input.status || 'ACTIVE',
    sortOrder: Number(input.sortOrder || 0),
  };
}

function decorate(ticket, sold, taxRate = 0) {
  const effective = computePrice(ticket, 1, taxRate);
  return {
    ...ticket,
    price: Number(ticket.price).toFixed(2),
    earlyBirdPrice: ticket.earlyBirdPrice ? Number(ticket.earlyBirdPrice).toFixed(2) : null,
    groupPrice: ticket.groupPrice ? Number(ticket.groupPrice).toFixed(2) : null,
    sold,
    available: ticket.quantity == null ? null : Math.max(0, ticket.quantity - sold),
    effectivePrice: effective.unitPrice,
    effectivePricing: effective.pricing,
  };
}

async function listPublic(eventId) {
  const event = await prisma.event.findFirst({
    where: { id: eventId, status: { in: ['APPROVED', 'PUBLISHED', 'COMPLETED'] } },
    select: { id: true, taxRate: true },
  });
  if (!event) throw httpError(404, 'Event not found');
  const tickets = await ticketRepository.listForEvent(eventId);
  const sold = await Promise.all(tickets.map((ticket) => ticketRepository.countSold(prisma, ticket.id)));
  return tickets.map((ticket, index) => decorate(ticket, sold[index], event.taxRate));
}

async function listOwned(eventId, organizerId) {
  const owned = await eventRepository.findOwnedId(eventId, organizerId);
  if (!owned) throw httpError(404, 'Event not found');
  const tickets = await ticketRepository.listOwned(eventId, organizerId);
  const sold = await Promise.all(tickets.map((ticket) => ticketRepository.countSold(prisma, ticket.id)));
  const event = await prisma.event.findUnique({ where: { id: eventId }, select: { taxRate: true } });
  return tickets.map((ticket, index) => decorate(ticket, sold[index], event.taxRate));
}

async function create(eventId, organizerId, input) {
  const owned = await eventRepository.findOwnedId(eventId, organizerId);
  if (!owned) throw httpError(404, 'Event not found');
  if (await ticketRepository.findForEventAndCode(eventId, input.code)) {
    throw httpError(409, 'A ticket with this code already exists for the event.');
  }
  const ticket = await ticketRepository.create({ ...normalize(input), eventId });
  await activityLogRepository.create({
    adminId: organizerId,
    action: 'TICKET_CATEGORY_CREATED',
    description: `Created ticket category ${ticket.name} (${ticket.code}).`,
    entityType: 'TICKET_CATEGORY',
    entityId: ticket.id,
  });
  return decorate(ticket, 0);
}

async function update(eventId, ticketId, organizerId, input) {
  const ticket = await ticketRepository.findById(ticketId);
  if (!ticket || ticket.eventId !== eventId || ticket.event.organizerId !== organizerId) {
    throw httpError(404, 'Ticket category not found');
  }
  const duplicate = await ticketRepository.findForEventAndCode(eventId, input.code);
  if (duplicate && duplicate.id !== ticketId) throw httpError(409, 'A ticket with this code already exists for the event.');
  const normalized = normalize(input);
  const sold = await ticketRepository.countSold(prisma, ticketId);
  if (normalized.quantity != null && sold > normalized.quantity) {
    throw httpError(409, `Cannot reduce capacity below the ${sold} tickets already sold or reserved.`);
  }
  const updated = await ticketRepository.update(ticketId, normalized);
  await activityLogRepository.create({
    adminId: organizerId,
    action: 'TICKET_CATEGORY_UPDATED',
    description: `Updated ticket category ${updated.name} (${updated.code}).`,
    entityType: 'TICKET_CATEGORY',
    entityId: ticketId,
  });
  return decorate(updated, sold);
}

async function remove(eventId, ticketId, organizerId) {
  const ticket = await ticketRepository.findById(ticketId);
  if (!ticket || ticket.eventId !== eventId || ticket.event.organizerId !== organizerId) {
    throw httpError(404, 'Ticket category not found');
  }
  const sold = await ticketRepository.countSold(prisma, ticketId);
  if (sold > 0) throw httpError(409, 'This ticket cannot be deleted because registrations use it. Disable it instead.');
  await ticketRepository.remove(ticketId);
  await activityLogRepository.create({
    adminId: organizerId,
    action: 'TICKET_CATEGORY_DELETED',
    description: `Deleted ticket category ${ticket.name} (${ticket.code}).`,
    entityType: 'TICKET_CATEGORY',
    entityId: ticketId,
  });
  return { id: ticketId };
}

module.exports = { listPublic, listOwned, create, update, remove, decorate };
