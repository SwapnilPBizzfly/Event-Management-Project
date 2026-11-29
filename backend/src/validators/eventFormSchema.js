'use strict';

const { z } = require('zod');

// Shared taxonomy with frontend/src/utils/createEvent.js. Keeping the lists in
// both runtimes explicit avoids shipping backend modules to the browser.
const EVENT_CATEGORIES = ['WORKSHOP', 'CONFERENCE', 'MEETUP', 'SEMINAR', 'CONCERT', 'WEBINAR', 'SPORTS', 'NETWORKING', 'OTHER'];
const VENUE_TYPES = ['PHYSICAL', 'ONLINE', 'HYBRID'];
const MEETING_PLATFORMS = ['ZOOM', 'GOOGLE_MEET', 'MICROSOFT_TEAMS', 'WEBEX', 'OTHER'];
const TICKET_TYPES = ['FREE', 'PAID'];
const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP'];
const VISIBILITIES = ['PUBLIC', 'PRIVATE', 'UNLISTED'];

// Multipart fields arrive as strings; JSON clients may send real booleans.
const BOOLEAN_FIELDS = [
  'enableOnlineRegistration',
  'requireOrganizerApproval',
  'allowRegistrationCancellation',
  'enableWaitlist',
  'sendRegistrationConfirmationEmail',
  'acceptTermsAndConditions',
  'removeImage',
];

const FIELD_NAMES = [
  'title', 'description', 'category', 'capacity',
  'startDate', 'startTime', 'endDate', 'endTime',
  'registrationDeadlineDate', 'registrationDeadlineTime', 'timezoneOffset',
  'venueType', 'venueName', 'address', 'city', 'state', 'postalCode',
  'meetingPlatform', 'meetingUrl', 'meetingInstructions',
  'ticketType', 'price', 'currency', 'minQuantity', 'maxQuantity',
  'visibility', 'removeImage',
  ...BOOLEAN_FIELDS,
];

const text = (value) => String(value ?? '').trim();

const normalize = (raw) => Object.fromEntries(FIELD_NAMES.map((field) => [field, text(raw[field])]));

function booleanValue(value, fallback = false) {
  if (value == null || value === '') return fallback;
  if (typeof value === 'boolean') return value;
  if (value === 1 || value === '1' || String(value).toLowerCase() === 'true') return true;
  if (value === 0 || value === '0' || String(value).toLowerCase() === 'false') return false;
  return null;
}

function isBooleanLike(value) {
  return booleanValue(value) !== null;
}

function numeric(value) {
  if (value == null || value === '') return NaN;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : NaN;
}

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function validTime(value) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function validOffset(value) {
  return /^[+-](?:0\d|1[0-4]):[0-5]\d$/.test(value);
}

function localDateTime(date, time, offset) {
  const zone = validOffset(offset) ? offset : '+00:00';
  const parsed = new Date(`${date}T${time}:00${zone}`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function isValidMeetingUrl(value) {
  if (!/^https:\/\//i.test(value)) return false;
  try {
    const url = new URL(value);
    return Boolean(url.hostname) && value.length <= 2048;
  } catch {
    return false;
  }
}

// Every field is permissive at the schema level so `.superRefine()` runs even
// for an empty payload and returns all field errors in a single response.
// Required/cross-field rules are enforced below and mirrored on the client.
const eventFormSchema = z.object(Object.fromEntries(
  FIELD_NAMES.map((field) => [field, z.any().optional()]),
)).superRefine((raw, ctx) => {
  const value = normalize(raw);
  const issue = (path, message) => ctx.addIssue({ code: 'custom', path: [path], message });

  const title = value.title;
  if (!title) issue('title', 'Event title is required.');
  else if (title.length > 160) issue('title', 'Event title must be 160 characters or fewer.');

  const description = value.description;
  if (!description) issue('description', 'Event description is required.');
  else if (description.length > 5000) issue('description', 'Event description must be 5000 characters or fewer.');

  if (!EVENT_CATEGORIES.includes(value.category)) issue('category', 'Choose a valid event category.');

  const capacity = numeric(raw.capacity);
  if (!Number.isFinite(capacity)) issue('capacity', 'Capacity is required.');
  else if (!Number.isInteger(capacity)) issue('capacity', 'Capacity must be a whole number.');
  else if (capacity < 1 || capacity > 100000) issue('capacity', 'Capacity must be between 1 and 100000.');

  const offset = value.timezoneOffset || '+00:00';
  if (!validOffset(offset)) issue('timezoneOffset', 'Enter a valid timezone offset.');

  for (const [field, label] of [
    ['startDate', 'Start date'],
    ['endDate', 'End date'],
    ['registrationDeadlineDate', 'Registration deadline date'],
  ]) {
    if (!value[field]) issue(field, `${label} is required.`);
    else if (!validDate(value[field])) issue(field, 'Use the YYYY-MM-DD format with a real calendar date.');
  }
  for (const [field, label] of [
    ['startTime', 'Start time'],
    ['endTime', 'End time'],
    ['registrationDeadlineTime', 'Registration deadline time'],
  ]) {
    if (!value[field]) issue(field, `${label} is required.`);
    else if (!validTime(value[field])) issue(field, 'Use the 24-hour HH:MM format.');
  }

  const start = localDateTime(value.startDate, value.startTime, offset);
  const end = localDateTime(value.endDate, value.endTime, offset);
  const deadline = localDateTime(value.registrationDeadlineDate, value.registrationDeadlineTime, offset);
  const now = Date.now();

  if (validDate(value.startDate) && validTime(value.startTime)) {
    if (!start) issue('startDate', 'Enter a valid event start date and time.');
    else if (start.getTime() <= now) issue('startDate', 'Event start must be in the future.');
  }
  if (validDate(value.endDate) && validTime(value.endTime)) {
    if (!end) issue('endDate', 'Enter a valid event end date and time.');
    else if (start && end <= start) issue('endDate', 'Event end must be after the start.');
  }
  if (validDate(value.registrationDeadlineDate) && validTime(value.registrationDeadlineTime)) {
    if (!deadline) issue('registrationDeadlineDate', 'Enter a valid registration deadline.');
    else {
      if (deadline.getTime() <= now) issue('registrationDeadlineDate', 'Registration deadline cannot be in the past.');
      if (start && deadline >= start) issue('registrationDeadlineDate', 'Registration deadline must be before the event starts.');
    }
  }

  const lengthIssues = [
    ['venueName', 200, 'Venue name'],
    ['address', 500, 'Address'],
    ['city', 120, 'City'],
    ['state', 120, 'State'],
    ['postalCode', 20, 'Postal code'],
    ['meetingUrl', 2048, 'Meeting URL'],
    ['meetingInstructions', 2000, 'Meeting instructions'],
  ];
  lengthIssues.forEach(([field, max, label]) => {
    if (value[field].length > max) issue(field, `${label} must be ${max} characters or fewer.`);
  });

  if (!VENUE_TYPES.includes(value.venueType)) {
    issue('venueType', 'Choose a venue type.');
  } else {
    const needsVenue = value.venueType === 'PHYSICAL' || value.venueType === 'HYBRID';
    const needsMeeting = value.venueType === 'ONLINE' || value.venueType === 'HYBRID';
    if (needsVenue) {
      if (!value.venueName) issue('venueName', 'Venue name is required for this venue type.');
      if (!value.address) issue('address', 'Complete address is required for this venue type.');
      if (!value.city) issue('city', 'City is required for this venue type.');
      if (!value.state) issue('state', 'State is required for this venue type.');
      if (!value.postalCode) issue('postalCode', 'Postal code is required for this venue type.');
    }
    if (needsMeeting) {
      if (!value.meetingUrl) issue('meetingUrl', 'Meeting URL is required for this venue type.');
      else if (!isValidMeetingUrl(value.meetingUrl)) issue('meetingUrl', 'Enter a valid HTTPS meeting URL.');
    }
  }

  if (value.meetingPlatform && !MEETING_PLATFORMS.includes(value.meetingPlatform)) {
    issue('meetingPlatform', 'Choose a valid meeting platform.');
  }

  if (!TICKET_TYPES.includes(value.ticketType)) {
    issue('ticketType', 'Choose a ticket type.');
  } else if (value.ticketType === 'PAID') {
    const price = numeric(raw.price);
    if (!Number.isFinite(price) || price <= 0) issue('price', 'Enter a price greater than zero for paid tickets.');
    else if (price > 1000000) issue('price', 'Price must be 1000000 or less.');

    if (value.currency && !CURRENCIES.includes(value.currency)) issue('currency', 'Choose a valid currency.');

    const min = numeric(raw.minQuantity);
    const max = numeric(raw.maxQuantity);
    if (!Number.isFinite(min) || !Number.isInteger(min) || min < 1 || min > 100000) {
      issue('minQuantity', 'Minimum quantity must be a whole number between 1 and 100000.');
    }
    if (!Number.isFinite(max) || !Number.isInteger(max) || max < 1 || max > 100000) {
      issue('maxQuantity', 'Maximum quantity must be a whole number between 1 and 100000.');
    } else if (Number.isInteger(min) && min >= 1 && max < min) {
      issue('maxQuantity', 'Maximum quantity must be greater than or equal to minimum quantity.');
    }
  }

  BOOLEAN_FIELDS.forEach((field) => {
    if (!isBooleanLike(raw[field])) issue(field, 'Enter true or false.');
  });
  if (!booleanValue(raw.acceptTermsAndConditions, false)) {
    issue('acceptTermsAndConditions', 'You must accept the terms and conditions.');
  }

  if (value.visibility && !VISIBILITIES.includes(value.visibility)) {
    issue('visibility', 'Choose a visibility option.');
  }
}).transform((raw) => {
  const value = normalize(raw);
  const free = value.ticketType === 'FREE';
  const offset = value.timezoneOffset || '+00:00';
  const start = localDateTime(value.startDate, value.startTime, offset);
  const end = localDateTime(value.endDate, value.endTime, offset);
  const deadline = localDateTime(value.registrationDeadlineDate, value.registrationDeadlineTime, offset);
  const physical = value.venueType === 'PHYSICAL' || value.venueType === 'HYBRID';
  const online = value.venueType === 'ONLINE' || value.venueType === 'HYBRID';

  return {
    title: value.title,
    description: value.description,
    category: value.category,
    capacity: numeric(raw.capacity),
    startDate: value.startDate,
    startTime: value.startTime,
    endDate: value.endDate,
    endTime: value.endTime,
    registrationDeadlineDate: value.registrationDeadlineDate,
    registrationDeadlineTime: value.registrationDeadlineTime,
    timezoneOffset: offset,
    venueType: value.venueType,
    venueName: physical ? value.venueName : '',
    address: physical ? value.address : '',
    city: physical ? value.city : '',
    state: physical ? value.state : '',
    postalCode: physical ? value.postalCode : '',
    meetingPlatform: online ? (value.meetingPlatform || 'OTHER') : '',
    meetingUrl: online ? value.meetingUrl : '',
    meetingInstructions: online ? value.meetingInstructions : '',
    ticketType: value.ticketType,
    price: free ? 0 : numeric(raw.price),
    currency: free ? 'INR' : (value.currency || 'INR'),
    minQuantity: free ? 1 : numeric(raw.minQuantity),
    maxQuantity: free ? 1 : numeric(raw.maxQuantity),
    enableOnlineRegistration: booleanValue(raw.enableOnlineRegistration, true),
    requireOrganizerApproval: booleanValue(raw.requireOrganizerApproval, false),
    allowRegistrationCancellation: booleanValue(raw.allowRegistrationCancellation, true),
    enableWaitlist: booleanValue(raw.enableWaitlist, false),
    sendRegistrationConfirmationEmail: booleanValue(raw.sendRegistrationConfirmationEmail, true),
    acceptTermsAndConditions: true,
    visibility: value.visibility || 'PUBLIC',
    removeImage: booleanValue(raw.removeImage, false),
    startAt: start ? start.toISOString() : '',
    endAt: end ? end.toISOString() : '',
    deadlineAt: deadline ? deadline.toISOString() : '',
  };
});

module.exports = {
  eventFormSchema,
  EVENT_CATEGORIES,
  VENUE_TYPES,
  MEETING_PLATFORMS,
  TICKET_TYPES,
  CURRENCIES,
  VISIBILITIES,
  isValidMeetingUrl,
};
