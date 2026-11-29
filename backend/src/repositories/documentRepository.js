'use strict';

const { prisma } = require('../config/prisma');

function create(client, data) {
  return client.paymentDocument.create({ data });
}

function findForOrder(orderId) {
  return prisma.paymentDocument.findMany({ where: { orderId }, orderBy: { issuedAt: 'desc' } });
}

function findOwned(id, userId) {
  return prisma.paymentDocument.findFirst({
    where: { id, order: { participantId: userId } },
    include: { order: { include: { event: { select: { title: true } } } } },
  });
}

function listMine(userId) {
  return prisma.paymentDocument.findMany({
    where: { order: { participantId: userId } },
    include: { order: { include: { event: { select: { title: true } } } } },
    orderBy: { issuedAt: 'desc' },
  });
}

module.exports = { create, findForOrder, findOwned, listMine };
