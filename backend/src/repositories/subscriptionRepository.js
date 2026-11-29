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

module.exports = { findByUser, upsert, deleteByUser, findAll };
