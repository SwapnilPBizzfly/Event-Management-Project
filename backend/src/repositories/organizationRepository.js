'use strict';

const { prisma } = require('../config/prisma');

function safeFields(row) {
  if (!row) return null;
  // The internal logo reference is never returned. Clients receive `hasLogo`
  // and fetch the bytes through the authenticated logo endpoint.
  const { logoUrl, ...fields } = row;
  return { ...fields, hasLogo: Boolean(logoUrl) };
}

function findByUser(userId, client = prisma) {
  return client.organization.findUnique({ where: { userId } });
}

async function getByUser(userId, client = prisma) {
  return safeFields(await findByUser(userId, client));
}

async function upsert(userId, data, client = prisma) {
  const row = await client.organization.upsert({
    where: { userId },
    update: data,
    create: { userId, name: '', ...data },
  });
  return safeFields(row);
}

async function setLogo(userId, logoUrl, client = prisma) {
  await upsert(userId, { logoUrl }, client);
  return getByUser(userId, client);
}

module.exports = { findByUser, getByUser, upsert, setLogo, safeFields };
