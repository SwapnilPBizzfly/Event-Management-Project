'use strict';

const { prisma } = require('../config/prisma');

function listForOrganizer(organizerId, filters = {}) {
  const where = { order: { event: { organizerId } } };
  if (filters.status && filters.status !== 'ALL') where.status = filters.status;
  if (filters.eventId) where.order = { ...where.order, eventId: filters.eventId };
  const q = String(filters.q || filters.search || '').trim();
  if (q) {
    where.OR = [
      { id: { contains: q, mode: 'insensitive' } },
      { gatewayRefundId: { contains: q, mode: 'insensitive' } },
      { order: { orderNumber: { contains: q, mode: 'insensitive' } } },
      { order: { event: { title: { contains: q, mode: 'insensitive' } } } },
      { requestedBy: { name: { contains: q, mode: 'insensitive' } } },
      { requestedBy: { email: { contains: q, mode: 'insensitive' } } },
    ];
  }
  if (filters.from || filters.to) {
    where.createdAt = {};
    if (filters.from) where.createdAt.gte = new Date(filters.from);
    if (filters.to) where.createdAt.lte = new Date(filters.to);
  }
  const take = Math.min(Math.max(Number(filters.limit) || 10, 1), 100);
  const skip = (Math.max(Number(filters.page) || 1, 1) - 1) * take;
  return prisma.$transaction([
    prisma.refund.findMany({
      where,
      include: {
        requestedBy: { select: { name: true, email: true } },
        order: {
          include: {
            event: { select: { id: true, title: true } },
            participant: { select: { name: true, email: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    }),
    prisma.refund.count({ where }),
  ]);
}

module.exports = { listForOrganizer };
