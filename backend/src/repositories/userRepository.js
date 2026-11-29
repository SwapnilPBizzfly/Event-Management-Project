'use strict';

const { prisma } = require('../config/prisma');

const publicFields = {
  id: true,
  name: true,
  email: true,
  mobile: true,
  role: true,
  isActive: true,
  createdAt: true,
};

// The stored file reference is internal. Profile responses expose only the
// boolean `hasPhoto`, while the authenticated photo endpoint serves the bytes.
const profileFields = {
  ...publicFields,
  photoUrl: true,
  designation: true,
  location: true,
  dateOfBirth: true,
  city: true,
  state: true,
  country: true,
  organizerStatus: true,
};

function findByEmail(email, client = prisma) {
  return client.user.findUnique({ where: { email } });
}

function findById(id, client = prisma) {
  return client.user.findUnique({ where: { id } });
}

function findAuthById(id, client = prisma) {
  return client.user.findUnique({
    where: { id },
    select: { id: true, name: true, email: true, mobile: true, role: true, isActive: true },
  });
}

function findPasswordStampById(id, client = prisma) {
  return client.user.findUnique({ where: { id }, select: { password: true } });
}

function findPublicById(id, client = prisma) {
  return client.user.findUnique({ where: { id }, select: publicFields });
}

function findProfileById(id, client = prisma) {
  return client.user.findUnique({ where: { id }, select: profileFields });
}

function create(data, client = prisma) {
  return client.user.create({ data });
}

function update(id, data, client = prisma) {
  return client.user.update({ where: { id }, data });
}

function updatePublic(id, data, client = prisma) {
  return client.user.update({ where: { id }, data, select: publicFields });
}

function findActiveOrganizer(client = prisma) {
  return client.user.findFirst({ where: { role: 'ORGANIZER', isActive: true }, select: { id: true } });
}

module.exports = {
  publicFields,
  findByEmail,
  findById,
  findAuthById,
  findPasswordStampById,
  findPublicById,
  findProfileById,
  create,
  update,
  updatePublic,
  findActiveOrganizer,
};
