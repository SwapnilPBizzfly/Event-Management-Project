'use strict';

const { prisma } = require('../config/prisma');

function listForEvent(eventId) {
  return prisma.ticketCategory.findMany({
    where: { eventId, status: 'ACTIVE' },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
  });
}

function listOwned(eventId, organizerId) {
  return prisma.ticketCategory.findMany({
    where: {
      eventId,
      event: { organizerId },
    },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
  });
}

function findById(id) {
  return prisma.ticketCategory.findUnique({
    where: { id },
    include: { event: { select: { id: true, organizerId: true, status: true, taxRate: true } } },
  });
}

function findForEventAndCode(eventId, code) {
  return prisma.ticketCategory.findUnique({ where: { eventId_code: { eventId, code } } });
}

function create(data) {
  return prisma.ticketCategory.create({ data });
}

function update(id, data) {
  return prisma.ticketCategory.update({ where: { id }, data });
}

function remove(id) {
  return prisma.ticketCategory.delete({ where: { id } });
}

// Seats held by confirmed or awaiting-payment registrations. Failed and
// expired registrations release their seats immediately. Quantity matters:
// a single registration can hold several tickets in one order.
async function countSold(client, ticketCategoryId) {
  const rows = await client.$queryRaw`
    SELECT COALESCE(SUM(COALESCE(o.quantity, 1)), 0)::int AS seats
    FROM registrations r
    LEFT JOIN orders o ON o.id = r.order_id
    WHERE r.ticket_category_id = ${ticketCategoryId}::uuid
      AND r.status = 'REGISTERED'
      AND r.payment_status IN ('NOT_REQUIRED', 'PENDING', 'PAID')
  `;
  return Number(rows[0]?.seats || 0);
}

module.exports = {
  listForEvent,
  listOwned,
  findById,
  findForEventAndCode,
  create,
  update,
  remove,
  countSold,
};
