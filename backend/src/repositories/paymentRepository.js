'use strict';

const { prisma } = require('../config/prisma');

function create(client, data) {
  return client.payment.create({ data });
}

function findById(id) {
  return prisma.payment.findUnique({ where: { id }, include: { order: { include: { event: true } } } });
}

function findByGatewayPaymentId(gatewayPaymentId) {
  return prisma.payment.findUnique({ where: { gatewayPaymentId } });
}

function findLatestForOrder(orderId) {
  return prisma.payment.findFirst({ where: { orderId }, orderBy: { createdAt: 'desc' } });
}

function update(client, id, data) {
  return client.payment.update({ where: { id }, data });
}

function listAll(filters = {}) {
  const where = {};
  if (filters.status && filters.status !== 'ALL') where.status = filters.status;
  return prisma.payment.findMany({
    where,
    include: {
      order: {
        include: {
          event: { select: { id: true, title: true } },
          participant: { select: { id: true, name: true, email: true } },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
    take: Math.min(Math.max(Number(filters.limit) || 10, 1), 100),
  });
}

function listForOrganizer(organizerId, filters = {}) {
  const where = { order: { event: { organizerId } } };
  if (filters.status && filters.status !== 'ALL') where.status = filters.status;
  const q = String(filters.q || filters.search || '').trim();
  if (q) {
    where.OR = [
      { gatewayPaymentId: { contains: q, mode: 'insensitive' } },
      { order: { orderNumber: { contains: q, mode: 'insensitive' } } },
      { order: { event: { title: { contains: q, mode: 'insensitive' } } } },
      { order: { participant: { name: { contains: q, mode: 'insensitive' } } } },
      { order: { participant: { email: { contains: q, mode: 'insensitive' } } } },
    ];
  }
  if (filters.eventId) where.order = { ...where.order, eventId: filters.eventId };
  if (filters.from || filters.to) {
    where.createdAt = {};
    if (filters.from) where.createdAt.gte = new Date(filters.from);
    if (filters.to) where.createdAt.lte = new Date(filters.to);
  }
  const take = Math.min(Math.max(Number(filters.limit) || 10, 1), 100);
  const skip = (Math.max(Number(filters.page) || 1, 1) - 1) * take;
  return prisma.$transaction([
    prisma.payment.findMany({
      where,
      include: { order: { include: { event: { select: { id: true, title: true } }, participant: { select: { id: true, name: true, email: true } }, ticketCategory: { select: { name: true } } } } },
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    }),
    prisma.payment.count({ where }),
  ]);
}

function exportForOrganizer(organizerId, filters = {}) {
  const where = { order: { event: { organizerId } } };
  if (filters.status && filters.status !== 'ALL') where.status = filters.status;
  const q = String(filters.q || filters.search || '').trim();
  if (q) {
    where.OR = [
      { gatewayPaymentId: { contains: q, mode: 'insensitive' } },
      { order: { orderNumber: { contains: q, mode: 'insensitive' } } },
      { order: { event: { title: { contains: q, mode: 'insensitive' } } } },
      { order: { participant: { name: { contains: q, mode: 'insensitive' } } } },
    ];
  }
  if (filters.eventId) where.order = { ...where.order, eventId: filters.eventId };
  if (filters.from || filters.to) {
    where.createdAt = {};
    if (filters.from) where.createdAt.gte = new Date(filters.from);
    if (filters.to) where.createdAt.lte = new Date(filters.to);
  }
  return prisma.payment.findMany({
    where,
    include: {
      order: {
        include: {
          event: { select: { id: true, title: true } },
          participant: { select: { id: true, name: true, email: true } },
          ticketCategory: { select: { name: true } },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
    take: 10000,
  });
}

function exportAll(filters = {}) {
  const where = {};
  if (filters.status && filters.status !== 'ALL') where.status = filters.status;
  if (filters.from || filters.to) {
    where.createdAt = {};
    if (filters.from) where.createdAt.gte = new Date(filters.from);
    if (filters.to) where.createdAt.lte = new Date(filters.to);
  }
  return prisma.payment.findMany({
    where,
    include: {
      order: {
        include: {
          event: { select: { id: true, title: true } },
          participant: { select: { id: true, name: true, email: true } },
          ticketCategory: { select: { name: true } },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
    take: 10000,
  });
}

module.exports = { create, findById, findByGatewayPaymentId, findLatestForOrder, update, listAll, listForOrganizer, exportForOrganizer, exportAll };
