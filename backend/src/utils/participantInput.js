'use strict';

const { participantRegistrationSchema } = require('../validators');

// Build the validated participant snapshot for a registration. Explicit
// whitespace-only values must not erase the defaults derived from the user.
function participantInput(user, body = {}) {
  const fallback = String(user.name || '').trim().split(/\s+/).filter(Boolean);
  const raw = body || {};
  const text = (value) => (typeof value === 'string' ? value.trim() : '');

  return participantRegistrationSchema.parse({
    firstName: text(raw.firstName) || fallback.shift() || 'Participant',
    lastName: text(raw.lastName) || fallback.join(' ') || 'Participant',
    email: text(raw.email) || user.email,
    mobile: text(raw.mobile) || user.mobile || '',
    country: typeof raw.country === 'string' ? raw.country.trim().toUpperCase() : undefined,
    gender: raw.gender,
    organization: raw.organization,
    designation: raw.designation,
    specialRequirements: raw.specialRequirements,
  });
}

module.exports = { participantInput };
