'use strict';

function toDate(value) {
  if (value == null) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Events created without an explicit end time still need a defensible status.
 * They are treated as running until the end of their start day (UTC), which
 * keeps all-day events out of the "ended" bucket midway through the day.
 */
function eventEndAt(event, now = new Date()) {
  const explicitEnd = toDate(event?.endAt) || toDate(event?.endsAt);
  if (explicitEnd) return explicitEnd;
  const start = toDate(event?.eventDate) || now;
  return new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate() + 1) - 1);
}

/**
 * One canonical, date-driven categorization used by every dashboard count and
 * by the event list. All comparisons are absolute instants (UTC milliseconds),
 * so browser/server time zones cannot change the result.
 */
function derivedEventStatus(event, now = new Date()) {
  const instant = toDate(now) || new Date();
  if (event?.status === 'CANCELLED' || event?.status === 'REJECTED') return 'CANCELLED';
  if (event?.status === 'COMPLETED') return 'ENDED';
  const start = toDate(event?.eventDate);
  if (!start) return 'ENDED';
  if (start > instant) return 'UPCOMING';
  if (eventEndAt(event, instant) > instant) return 'RUNNING';
  return 'ENDED';
}

module.exports = { derivedEventStatus, eventEndAt };
