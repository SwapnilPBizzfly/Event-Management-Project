'use strict';

const { prisma } = require('../config/prisma');

function findByUser(userId, client = prisma) {
  return client.userPreference.findUnique({ where: { userId } });
}

function findManyByUsers(userIds, client = prisma) {
  return client.userPreference.findMany({ where: { userId: { in: userIds } } });
}

function upsert(userId, data, client = prisma) {
  return client.userPreference.upsert({
    where: { userId },
    update: data,
    create: { userId, theme: 'light', ...data },
  });
}

module.exports = { findByUser, findManyByUsers, upsert };
