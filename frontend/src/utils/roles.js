// Eventora has exactly two application roles: ORGANIZER and PARTICIPANT.
const ORGANIZER_ROLES = new Set(['ORGANIZER']);

export const isOrganizer = (role) => ORGANIZER_ROLES.has(role);
export const isParticipant = (role) => role === 'PARTICIPANT';
export const normalizeRole = (role) => (isOrganizer(role) ? 'ORGANIZER' : role);
