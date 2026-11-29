'use strict';

const organizationRepository = require('../repositories/organizationRepository');
const userRepository = require('../repositories/userRepository');
const { isOrganizer } = require('../utils/roles');
const { httpError } = require('../utils/httpError');

// Only organizers may own an organization; the shared helper enforces the two-role model.
function assertOrganizer(user) {
  if (!isOrganizer(user?.role)) throw httpError(403, 'Organization settings are available to organizers only.');
}

async function get(user) {
  assertOrganizer(user);
  const owner = await userRepository.findById(user.id);
  if (!owner) throw httpError(404, 'Account not found.');
  const organization = await organizationRepository.getByUser(user.id);
  return organization || {
    id: null,
    userId: user.id,
    name: owner.name || '',
    logoUrl: null,
    email: owner.email || null,
    contactNumber: owner.mobile || null,
    website: null,
    address: null,
    description: null,
    hasLogo: false,
  };
}

async function update(user, body) {
  assertOrganizer(user);
  const data = {};
  for (const field of ['name', 'email', 'contactNumber', 'website', 'address', 'description']) {
    if (body[field] !== undefined) data[field] = body[field];
  }
  return organizationRepository.upsert(user.id, data);
}

module.exports = { get, update, assertOrganizer };
