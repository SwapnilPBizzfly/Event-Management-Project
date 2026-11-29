'use strict';

const { prisma } = require('../config/prisma');

function create(data, client = prisma) {
  return client.activityLog.create({ data });
}

function findMany(where, take, client = prisma) {
  return client.activityLog.findMany({ where, orderBy: { createdAt: 'desc' }, take });
}

function search(where, take = 8, select) {
  return prisma.activityLog.findMany({ where, take, orderBy: { createdAt: 'desc' }, select });
}

function count(where, client = prisma) {
  return client.activityLog.count({ where });
}

function deleteMany(where, client = prisma) {
  return client.activityLog.deleteMany({ where });
}

module.exports = { create, findMany, search, count, deleteMany };
