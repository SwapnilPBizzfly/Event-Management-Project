import { isOrganizer } from './roles';

export function eventBrowsePath(role) {
  if (isOrganizer(role)) return '/organizer/events';
  if (role === 'PARTICIPANT') return '/participant/events';
  return '/events';
}

export function eventDetailPath(id, role) {
  if (isOrganizer(role)) return `/organizer/events/${id}`;
  if (role === 'PARTICIPANT') return `/participant/events/${id}`;
  return `/events/${id}`;
}

export function formatShortDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date TBC';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
