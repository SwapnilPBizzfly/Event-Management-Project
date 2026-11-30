'use strict';

const { prisma } = require('../config/prisma');

const orderInclude = {
  event: {
    select: {
      id: true, title: true, eventDate: true, venueName: true, location: true,
      address: true, city: true, description: true, organizerId: true,
      taxRate: true, taxLabel: true, status: true,
    },
  },
  ticketCategory: { select: { id: true, name: true, code: true, kind: true } },
  participant: { select: { id: true, name: true, email: true, mobile: true } },
  payments: {
    orderBy: { createdAt: 'desc' },
    take: 1,
    select: {
      id: true,
      gatewayPaymentId: true,
      status: true,
      amount: true,
      currency: true,
      method: true,
      paidAt: true,
      createdAt: true,
    },
  },
};

function create(client, data) {
  return client.order.create({ data, include: orderInclude });
}

function findById(id) {
  return prisma.order.findUnique({ where: { id }, include: orderInclude });
}

function findOwned(id, participantId) {
  return prisma.order.findFirst({ where: { id, participantId }, include: orderInclude });
}

function findByGatewayOrderId(gatewayOrderId) {
  return prisma.order.findUnique({ where: { gatewayOrderId }, include: orderInclude });
}

function findByIdempotencyKey(key, participantId) {
  return prisma.order.findFirst({ where: { idempotencyKey: key, participantId }, include: orderInclude });
}

function findActiveForRegistration(eventId, participantId) {
  return prisma.order.findFirst({
    where: {
      eventId,
      participantId,
      status: { in: ['CREATED', 'PENDING'] },
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: 'desc' },
    include: orderInclude,
  });
}

function update(client, id, data) {
  return client.order.update({ where: { id }, data, include: orderInclude });
}

function normalizeStatus(status) {
  if (Array.isArray(status)) return status.map((value) => String(value || '').trim().toUpperCase()).filter(Boolean);
  const value = String(status || '').trim().toUpperCase();
  if (!value || value === 'ALL') return null;
  if (value === 'SUCCESS' || value === 'SUCCESSFUL' || value === 'SUCCEEDED') return 'PAID';
  return value;
}

function listForParticipant(participantId, filters = {}) {
  const where = { participantId };
  const status = normalizeStatus(filters.status);
  if (status) where.status = Array.isArray(status) ? { in: status } : status;
  const q = String(filters.q || filters.search || '').trim();
  if (q) {
    where.OR = [
      { orderNumber: { contains: q, mode: 'insensitive' } },
      { event: { title: { contains: q, mode: 'insensitive' } } },
      { payments: { some: { gatewayPaymentId: { contains: q, mode: 'insensitive' } } } },
    ];
  }
  const take = Math.min(Math.max(Number(filters.limit) || 10, 1), 50);
  const skip = (Math.max(Number(filters.page) || 1, 1) - 1) * take;
  const sort = String(filters.sort || 'newest').toLowerCase();
  const orderBy = sort === 'oldest' ? { createdAt: 'asc' } : { createdAt: 'desc' };
  return prisma.$transaction([
    prisma.order.findMany({ where, include: orderInclude, orderBy, skip, take }),
    prisma.order.count({ where }),
  ]);
}

function listForOrganizer(organizerId, filters = {}) {
  const where = { event: { organizerId } };
  const status = normalizeStatus(filters.status);
  if (status) where.status = Array.isArray(status) ? { in: status } : status;
  if (filters.eventId) where.eventId = filters.eventId;
  const q = String(filters.q || filters.search || '').trim();
  if (q) {
    where.OR = [
      { orderNumber: { contains: q, mode: 'insensitive' } },
      { participant: { name: { contains: q, mode: 'insensitive' } } },
      { participant: { email: { contains: q, mode: 'insensitive' } } },
      { event: { title: { contains: q, mode: 'insensitive' } } },
      { payments: { some: { gatewayPaymentId: { contains: q, mode: 'insensitive' } } } },
    ];
  }
  if (filters.from || filters.to) {
    where.createdAt = {};
    if (filters.from) where.createdAt.gte = new Date(filters.from);
    if (filters.to) where.createdAt.lte = new Date(filters.to);
  }
  const take = Math.min(Math.max(Number(filters.limit) || 10, 1), 100);
  const skip = (Math.max(Number(filters.page) || 1, 1) - 1) * take;
  const sort = String(filters.sort || 'newest').toLowerCase();
  const orderBy = sort === 'oldest' ? { createdAt: 'asc' } : { createdAt: 'desc' };
  return prisma.$transaction([
    prisma.order.findMany({ where, include: orderInclude, orderBy, skip, take }),
    prisma.order.count({ where }),
  ]);
}

function findExpired(before, limit = 50) {
  return prisma.order.findMany({
    where: { status: { in: ['CREATED', 'PENDING'] }, expiresAt: { lt: before } },
    take: limit,
    include: { registrations: { select: { id: true } } },
  });
}

function summaryForOrganizer(organizerId) {
  return prisma.order.groupBy({
    by: ['status'],
    where: { event: { organizerId } },
    _sum: { total: true },
    _count: { _all: true },
  });
}

module.exports = {
  create,
  findById,
  findOwned,
  findByGatewayOrderId,
  findByIdempotencyKey,
  findActiveForRegistration,
  update,
  listForParticipant,
  listForOrganizer,
  findExpired,
  summaryForOrganizer,
};
