'use strict';

// Eventora has exactly two roles: ORGANIZER and PARTICIPANT. All authorization
// boundaries use these names directly; there is no legacy alias or platform
// administrator role.
function isOrganizer(role) {
  return role === 'ORGANIZER';
}

function isParticipant(role) {
  return role === 'PARTICIPANT';
}

module.exports = { isOrganizer, isParticipant };
