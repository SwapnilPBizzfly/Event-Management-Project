'use strict';

const { prisma } = require('../config/prisma');

function findByUser(userId, client = prisma) {
  return client.subscription.findUnique({ where: { userId } });
}

function upsert(userId, client = prisma) {
  return client.subscription.upsert({ where: { userId }, update: {}, create: { userId } });
}

function deleteByUser(userId, client = prisma) {
  return client.subscription.deleteMany({ where: { userId } });
}

function findAll(client = prisma) {
  return client.subscription.findMany({ select: { userId: true } });
}

function findWithUsers(client = prisma) {
  return client.subscription.findMany({
    include: { user: { select: { id: true, name: true, email: true, createdAt: true } } },
    orderBy: { createdAt: 'desc' },
  });
}

module.exports = { findByUser, upsert, deleteByUser, findAll, findWithUsers };
