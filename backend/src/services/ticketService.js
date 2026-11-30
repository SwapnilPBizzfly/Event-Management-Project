'use strict';

const { randomBytes } = require('node:crypto');
const ticketRepository = require('../repositories/ticketRepository');
const eventRepository = require('../repositories/eventRepository');
const activityLogRepository = require('../repositories/activityLogRepository');
const { prisma } = require('../config/prisma');
const { computePrice } = require('./pricingService');
const { httpError } = require('../utils/httpError');
const { ticketWriteSchema, ticketStatusSchema } = require('../validators');

function toInput(value) {
  if (value === '' || value == null) return null;
  return value;
}

function pick(body, ...keys) {
  for (const key of keys) {
    const value = body?.[key];
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return undefined;
}

function money(value) {
  const amount = Number(value);
  return Number.isFinite(amount) ? amount.toFixed(2) : '0.00';
}

function codeFromName(value) {
  const base = String(value || 'TICKET')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 30);
  return base || 'TICKET';
}

function canonicalKind(value, currentKind) {
  const kind = String(value || 'STANDARD').toUpperCase();
  if (kind === 'FREE') return 'FREE';
  if (kind === 'PAID') return currentKind && currentKind !== 'FREE' ? currentKind : 'STANDARD';
  return kind;
}

function canonicalStatus(value) {
  const status = String(value || 'ACTIVE').toUpperCase();
  return status === 'INACTIVE' ? 'DISABLED' : status;
}

// The ticket-management screen uses descriptive field names while the older
// ticket catalog (and its persisted records) uses shorter names. Everything is
// converted to one canonical payload before validation so no route can bypass
// the same rules.
function usableDiscount(value) {
  const percent = Number(value);
  return Number.isFinite(percent) && percent >= 0 && percent < 100;
}

function canonicalize(body = {}, currentTicket = null) {
  const kind = canonicalKind(pick(body, 'kind', 'ticketType'), currentTicket?.kind);
  const rawPrice = pick(body, 'price', 'ticketPrice');
  const price = kind === 'FREE' ? 0 : (rawPrice ?? 0);
  const earlyBirdDiscount = kind === 'FREE' ? null : pick(body, 'earlyBirdDiscount');
  const groupDiscount = kind === 'FREE' ? null : pick(body, 'groupDiscount');
  const hasEarlyBird = earlyBirdDiscount !== undefined && earlyBirdDiscount !== null;
  const hasGroup = groupDiscount !== undefined && groupDiscount !== null;
  // Convert a percentage to a stored price only when it is a valid percentage.
  // Invalid values are left for the validator to report against the discount
  // field itself instead of surfacing a confusing derived-price error.
  const earlyBirdPrice = kind === 'FREE'
    ? null
    : hasEarlyBird && usableDiscount(earlyBirdDiscount)
      ? money(Number(price) * (1 - Number(earlyBirdDiscount) / 100))
      : pick(body, 'earlyBirdPrice');
  const groupPrice = kind === 'FREE'
    ? null
    : hasGroup && usableDiscount(groupDiscount)
      ? money(Number(price) * (1 - Number(groupDiscount) / 100))
      : pick(body, 'groupPrice');

  return {
    name: pick(body, 'name', 'ticketName'),
    code: pick(body, 'code', 'ticketCode'),
    description: toInput(pick(body, 'description', 'ticketDescription')),
    kind,
    price,
    quantity: pick(body, 'quantity', 'totalQuantity'),
    maxPerOrder: pick(body, 'maxPerOrder', 'maxPerParticipant'),
    salesStartAt: pick(body, 'salesStartAt', 'salesStartDate'),
    salesEndAt: pick(body, 'salesEndAt', 'salesEndDate'),
    earlyBirdPrice,
    earlyBirdDiscount,
    earlyBirdEndsAt: kind === 'FREE' ? null : pick(body, 'earlyBirdEndsAt', 'earlyBirdEndDate'),
    groupMinQuantity: kind === 'FREE' ? null : (pick(body, 'groupMinQuantity', 'groupMinTickets') ?? (hasGroup ? 2 : undefined)),
    groupPrice,
    groupDiscount,
    status: canonicalStatus(pick(body, 'status')),
    sortOrder: pick(body, 'sortOrder', 'displayOrder') ?? 0,
  };
}

function parseTicketInput(body, currentTicket = null) {
  const canonical = canonicalize(body, currentTicket);
  canonical.code = canonical.code || currentTicket?.code || codeFromName(canonical.name);
  return ticketWriteSchema.parse(canonical);
}

function normalize(input) {
  return {
    name: input.name,
    code: input.code,
    description: toInput(input.description) || null,
    kind: input.kind || 'STANDARD',
    price: money(input.price),
    earlyBirdPrice: input.earlyBirdPrice == null ? null : money(input.earlyBirdPrice),
    earlyBirdEndsAt: input.earlyBirdEndsAt ? new Date(input.earlyBirdEndsAt) : null,
    groupMinQuantity: input.groupMinQuantity == null ? null : Number(input.groupMinQuantity),
    groupPrice: input.groupPrice == null ? null : money(input.groupPrice),
    quantity: input.quantity == null ? null : Number(input.quantity),
    maxPerOrder: Number(input.maxPerOrder || 10),
    salesStartAt: input.salesStartAt ? new Date(input.salesStartAt) : null,
    salesEndAt: input.salesEndAt ? new Date(input.salesEndAt) : null,
    status: canonicalStatus(input.status || 'ACTIVE'),
    sortOrder: Number(input.sortOrder || 0),
  };
}

function discountPercent(price, reducedPrice) {
  if (reducedPrice == null || Number(price) <= 0) return null;
  const percent = ((Number(price) - Number(reducedPrice)) / Number(price)) * 100;
  return Number(percent.toFixed(2));
}

function decorate(ticket, sold, taxRate = 0) {
  const effective = computePrice(ticket, 1, taxRate);
  return {
    ...ticket,
    price: money(ticket.price),
    earlyBirdPrice: ticket.earlyBirdPrice == null ? null : money(ticket.earlyBirdPrice),
    groupPrice: ticket.groupPrice == null ? null : money(ticket.groupPrice),
    sold,
    soldQuantity: sold,
    available: ticket.quantity == null ? null : Math.max(0, ticket.quantity - sold),
    effectivePrice: effective.unitPrice,
    effectivePricing: effective.pricing,
    // Descriptive aliases used by the ticket-management screen. They are
    // derived from the canonical columns, never stored twice.
    ticketName: ticket.name,
    ticketType: ticket.kind === 'FREE' ? 'FREE' : 'PAID',
    totalQuantity: ticket.quantity,
    maxPerParticipant: ticket.maxPerOrder,
    salesStartDate: ticket.salesStartAt,
    salesEndDate: ticket.salesEndAt,
    earlyBirdDiscount: discountPercent(ticket.price, ticket.earlyBirdPrice),
    earlyBirdEndDate: ticket.earlyBirdEndsAt,
    groupDiscount: discountPercent(ticket.price, ticket.groupPrice),
    statusLabel: canonicalStatus(ticket.status) === 'DISABLED' ? 'Inactive' : 'Active',
  };
}

// Every ticket write locks the owning event row first. Registration and
// checkout use the same lock, which serialises capacity decisions for an
// event and prevents two concurrent writes from racing on one category.
async function withOwnedEvent(eventId, organizerId, work) {
  return prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw`
      SELECT id, organizer_id FROM events WHERE id = ${eventId}::uuid FOR UPDATE
    `;
    if (!rows.length || rows[0].organizer_id !== organizerId) throw httpError(404, 'Event not found');
    return work(tx);
  });
}

async function eventTaxRate(client, eventId) {
  const event = await client.event.findUnique({ where: { id: eventId }, select: { taxRate: true } });
  return Number(event?.taxRate) || 0;
}

async function assertEventId(eventId) {
  if (typeof eventId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(eventId)) {
    throw httpError(400, 'Choose a valid event.');
  }
  return eventId;
}

async function assertTicketId(ticketId) {
  if (typeof ticketId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(ticketId)) {
    throw httpError(400, 'Choose a valid ticket category.');
  }
  return ticketId;
}

async function resolveCode(tx, eventId, requestedCode, name, currentId) {
  const base = String(requestedCode || codeFromName(name)).toUpperCase();
  let code = base;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const existing = await tx.ticketCategory.findUnique({ where: { eventId_code: { eventId, code } } });
    if (!existing || existing.id === currentId) return code;
    code = `${base.slice(0, 30)}_${randomBytes(2).toString('hex').toUpperCase()}`;
  }
  throw httpError(409, 'Could not generate a unique ticket code. Please supply one.');
}

async function assertUniqueName(tx, eventId, name, currentId) {
  const duplicate = await tx.ticketCategory.findFirst({
    where: { eventId, name: { equals: name, mode: 'insensitive' } },
    select: { id: true },
  });
  if (duplicate && duplicate.id !== currentId) {
    throw httpError(409, 'A ticket category with this name already exists for the event.');
  }
}

function salesState(ticket, now = new Date()) {
  const start = ticket.salesStartAt ? new Date(ticket.salesStartAt) : null;
  const end = ticket.salesEndAt ? new Date(ticket.salesEndAt) : null;
  if (start && start > now) return { open: false, reason: 'Sales have not started yet.', startsAt: start, endsAt: end };
  if (end && end <= now) return { open: false, reason: 'Ticket sales have ended.', startsAt: start, endsAt: end };
  return { open: true, reason: null, startsAt: start, endsAt: end };
}

async function listPublic(eventId) {
  await assertEventId(eventId);
  const event = await prisma.event.findFirst({
    where: { id: eventId, status: { in: ['APPROVED', 'PUBLISHED', 'COMPLETED'] } },
    select: { id: true, taxRate: true },
  });
  if (!event) throw httpError(404, 'Event not found');
  const tickets = await ticketRepository.listForEvent(eventId);
  const sold = await Promise.all(tickets.map((ticket) => ticketRepository.countSold(prisma, ticket.id)));
  return tickets.map((ticket, index) => {
    const decorated = decorate(ticket, sold[index], event.taxRate);
    const sale = salesState(ticket);
    return { ...decorated, saleOpen: sale.open, saleReason: sale.reason };
  });
}

async function listOwned(eventId, organizerId) {
  await assertEventId(eventId);
  const owned = await eventRepository.findOwnedId(eventId, organizerId);
  if (!owned) throw httpError(404, 'Event not found');
  const tickets = await ticketRepository.listOwned(eventId, organizerId);
  const sold = await Promise.all(tickets.map((ticket) => ticketRepository.countSold(prisma, ticket.id)));
  const event = await prisma.event.findUnique({ where: { id: eventId }, select: { taxRate: true } });
  return tickets.map((ticket, index) => decorate(ticket, sold[index], event?.taxRate));
}

async function detail(ticketId, user) {
  await assertTicketId(ticketId);
  const ticket = await ticketRepository.findById(ticketId);
  if (!ticket) throw httpError(404, 'Ticket category not found');
  const owned = user?.role === 'ORGANIZER' && ticket.event.organizerId === user.id;
  if (!owned && (ticket.status !== 'ACTIVE' || !['APPROVED', 'PUBLISHED', 'COMPLETED'].includes(ticket.event.status))) {
    throw httpError(404, 'Ticket category not found');
  }
  const sold = await ticketRepository.countSold(prisma, ticketId);
  return decorate(ticket, sold, Number(ticket.event.taxRate) || 0);
}

async function create(eventId, organizerId, body) {
  await assertEventId(eventId);
  const input = parseTicketInput(body);
  return withOwnedEvent(eventId, organizerId, async (tx) => {
    await assertUniqueName(tx, eventId, input.name);
    const code = await resolveCode(tx, eventId, input.code, input.name);
    const ticket = await tx.ticketCategory.create({ data: { ...normalize(input), eventId, code } });
    const taxRate = await eventTaxRate(tx, eventId);
    await activityLogRepository.create({
      adminId: organizerId,
      actorId: organizerId,
      actorRole: 'ORGANIZER',
      eventId,
      action: 'TICKET_CATEGORY_CREATED',
      activityType: 'TICKET_CATEGORY_CREATED',
      description: `Created ticket category ${ticket.name} (${ticket.code}).`,
      entityType: 'TICKET_CATEGORY',
      entityId: ticket.id,
    }, tx);
    return decorate(ticket, 0, taxRate);
  });
}

async function createFromBody(organizerId, body) {
  return create(await assertEventId(body?.eventId || body?.event_id), organizerId, body);
}

async function update(eventId, ticketId, organizerId, body) {
  await assertEventId(eventId);
  await assertTicketId(ticketId);
  return withOwnedEvent(eventId, organizerId, async (tx) => {
    const ticket = await tx.ticketCategory.findUnique({ where: { id: ticketId }, include: { event: true } });
    if (!ticket || ticket.eventId !== eventId || ticket.event.organizerId !== organizerId) {
      throw httpError(404, 'Ticket category not found');
    }
    const input = parseTicketInput(body, ticket);
    await assertUniqueName(tx, eventId, input.name, ticketId);
    const code = await resolveCode(tx, eventId, input.code, input.name, ticketId);
    const sold = await ticketRepository.countSold(tx, ticketId);
    if (input.quantity != null && sold > Number(input.quantity)) {
      throw httpError(409, `Cannot reduce capacity below the ${sold} tickets already sold or reserved.`);
    }
    const updated = await tx.ticketCategory.update({
      where: { id: ticketId },
      data: { ...normalize(input), code },
    });
    const taxRate = await eventTaxRate(tx, eventId);
    const changedFields = [];
    if (input.quantity != null && Number(input.quantity) !== Number(ticket.quantity)) changedFields.push('TICKET_QUANTITY_UPDATED');
    if (input.price != null && Number(input.price) !== Number(ticket.price)) changedFields.push('TICKET_PRICE_UPDATED');
    const activityType = changedFields.length === 1 ? changedFields[0] : 'TICKET_CATEGORY_UPDATED';
    await activityLogRepository.create({
      adminId: organizerId,
      actorId: organizerId,
      actorRole: 'ORGANIZER',
      eventId,
      action: 'TICKET_CATEGORY_UPDATED',
      activityType,
      description: `Updated ticket category ${updated.name} (${updated.code}).`,
      entityType: 'TICKET_CATEGORY',
      entityId: ticketId,
      metadata: { changedFields },
    }, tx);
    return decorate(updated, sold, taxRate);
  });
}

async function findOwnedTicket(ticketId, organizerId, client = prisma) {
  const ticket = await client.ticketCategory.findUnique({
    where: { id: ticketId },
    include: { event: { select: { id: true, organizerId: true } } },
  });
  if (!ticket || ticket.event.organizerId !== organizerId) throw httpError(404, 'Ticket category not found');
  return ticket;
}

async function updateById(ticketId, organizerId, body) {
  await assertTicketId(ticketId);
  const ticket = await findOwnedTicket(ticketId, organizerId);
  return update(ticket.eventId, ticketId, organizerId, body);
}

async function remove(eventId, ticketId, organizerId) {
  await assertEventId(eventId);
  await assertTicketId(ticketId);
  return withOwnedEvent(eventId, organizerId, async (tx) => {
    const ticket = await tx.ticketCategory.findUnique({ where: { id: ticketId }, include: { event: true } });
    if (!ticket || ticket.eventId !== eventId || ticket.event.organizerId !== organizerId) {
      throw httpError(404, 'Ticket category not found');
    }
    const sold = await ticketRepository.countSold(tx, ticketId);
    if (sold > 0) throw httpError(409, 'This ticket cannot be deleted because registrations use it. Disable it instead.');
    await tx.ticketCategory.delete({ where: { id: ticketId } });
    await activityLogRepository.create({
      adminId: organizerId,
      actorId: organizerId,
      actorRole: 'ORGANIZER',
      eventId,
      action: 'TICKET_CATEGORY_DELETED',
      activityType: 'TICKET_CATEGORY_DELETED',
      description: `Deleted ticket category ${ticket.name} (${ticket.code}).`,
      entityType: 'TICKET_CATEGORY',
      entityId: ticketId,
    }, tx);
    return { id: ticketId };
  });
}

async function removeById(ticketId, organizerId) {
  await assertTicketId(ticketId);
  const ticket = await findOwnedTicket(ticketId, organizerId);
  return remove(ticket.eventId, ticketId, organizerId);
}

async function setStatus(ticketId, organizerId, body) {
  await assertTicketId(ticketId);
  const { status } = ticketStatusSchema.parse(body || {});
  const ticket = await findOwnedTicket(ticketId, organizerId);
  return withOwnedEvent(ticket.eventId, organizerId, async (tx) => {
    const updated = await tx.ticketCategory.update({
      where: { id: ticketId },
      data: { status: canonicalStatus(status) },
    });
    const taxRate = await eventTaxRate(tx, ticket.eventId);
    await activityLogRepository.create({
      adminId: organizerId,
      actorId: organizerId,
      actorRole: 'ORGANIZER',
      eventId: ticket.eventId,
      action: 'TICKET_CATEGORY_STATUS_UPDATED',
      activityType: 'TICKET_CATEGORY_UPDATED',
      description: `${canonicalStatus(status) === 'ACTIVE' ? 'Activated' : 'Deactivated'} ticket category ${updated.name}.`,
      entityType: 'TICKET_CATEGORY',
      entityId: ticketId,
    }, tx);
    const sold = await ticketRepository.countSold(tx, ticketId);
    return decorate(updated, sold, taxRate);
  });
}

module.exports = {
  listPublic,
  listOwned,
  detail,
  create,
  createFromBody,
  update,
  updateById,
  remove,
  removeById,
  setStatus,
  parseTicketInput,
  decorate,
};
