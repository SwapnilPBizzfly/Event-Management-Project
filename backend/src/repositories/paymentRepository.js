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
  if (filters.from || filters.to) {
    where.createdAt = {};
    if (filters.from) where.createdAt.gte = new Date(filters.from);
    if (filters.to) where.createdAt.lte = new Date(filters.to);
  }
  const take = Math.min(Math.max(Number(filters.limit) || 10, 1), 100);
  return prisma.payment.findMany({
    where,
    include: { order: { include: { event: { select: { id: true, title: true } }, participant: { select: { id: true, name: true, email: true } } } } },
    orderBy: { createdAt: 'desc' },
    take,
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
        },
      },
    },
    orderBy: { createdAt: 'desc' },
    take: 10000,
  });
}

module.exports = { create, findById, findByGatewayPaymentId, findLatestForOrder, update, listAll, listForOrganizer, exportAll };
