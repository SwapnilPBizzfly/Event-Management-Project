'use strict';

const eventFormRepository = require('../repositories/eventFormRepository');
const eventService = require('./eventService');
const eventImageService = require('./eventImageService');
const subscriptionRepository = require('../repositories/subscriptionRepository');
const notificationService = require('./notificationService');
const { httpError } = require('../utils/httpError');
const { notifySafely } = require('../utils/notify');
const { isOrganizer } = require('../utils/roles');
const { assetUrl } = require('../utils/assetUrl');

const PLATFORM_LABELS = {
  ZOOM: 'Zoom',
  GOOGLE_MEET: 'Google Meet',
  MICROSOFT_TEAMS: 'Microsoft Teams',
  WEBEX: 'Webex',
  OTHER: 'Online meeting',
};

function assertOrganizer(organizer) {
  if (!isOrganizer(organizer?.role)) throw httpError(403, 'You do not have permission to manage events.');
}

function pieces(value, imageFile, imageMimeType) {
  const physical = value.venueType === 'PHYSICAL' || value.venueType === 'HYBRID';
  const online = value.venueType === 'ONLINE' || value.venueType === 'HYBRID';
  const location = physical
    ? (value.city || value.venueName || value.address || 'Venue to be confirmed')
    : (PLATFORM_LABELS[value.meetingPlatform] || 'Online event');

  return {
    event: {
      title: value.title,
      description: value.description,
      eventDate: new Date(value.startAt),
      endAt: new Date(value.endAt),
      registrationDeadline: new Date(value.deadlineAt),
      eventType: value.category,
      eventCategory: value.category,
      // Legacy browse/search filters still read these columns.
      location: location.slice(0, 250),
      venueName: physical ? value.venueName : null,
      address: physical ? value.address : null,
      city: physical ? value.city : null,
      capacity: value.capacity,
      visibility: value.visibility,
      venueType: value.venueType,
      ticketAccess: value.ticketType,
      termsAccepted: value.acceptTermsAndConditions,
      collectMoney: value.ticketType === 'PAID',
      amountPerPerson: value.ticketType === 'PAID' ? value.price : null,
      imageFile: imageFile ?? null,
      imageMimeType: imageFile ? imageMimeType : null,
      status: 'PUBLISHED',
    },
    venue: {
      venueType: value.venueType,
      venueName: physical ? value.venueName : null,
      address: physical ? value.address : null,
      city: physical ? value.city : null,
      state: physical ? value.state : null,
      postalCode: physical ? value.postalCode : null,
      meetingPlatform: online ? value.meetingPlatform : null,
      meetingUrl: online ? value.meetingUrl : null,
      meetingInstructions: online ? value.meetingInstructions || null : null,
    },
    ticket: {
      ticketType: value.ticketType,
      price: value.price,
      currency: value.currency,
      minQuantity: value.minQuantity,
      maxQuantity: value.maxQuantity,
    },
    settings: {
      enableOnlineRegistration: value.enableOnlineRegistration,
      requireOrganizerApproval: value.requireOrganizerApproval,
      allowRegistrationCancellation: value.allowRegistrationCancellation,
      enableWaitlist: value.enableWaitlist,
      sendRegistrationConfirmationEmail: value.sendRegistrationConfirmationEmail,
      acceptTermsAndConditions: value.acceptTermsAndConditions,
    },
  };
}

async function notifySubscribers(event) {
  const subscribers = await subscriptionRepository.findAll();
  if (!subscribers.length) return;
  await notificationService.createNotifications(
    subscribers.map(({ userId }) => ({
      userId,
      eventId: event.id,
      type: 'NEW_EVENT',
      title: 'New Event Published',
      message: `${event.title} — ${event.eventDate.toLocaleString()} at ${event.location}.`,
    })),
  );
}

async function create(value, image, organizer) {
  assertOrganizer(organizer);

  // Write first and delete on failure so a transaction rollback can never
  // leave an orphaned cover image on disk.
  let storedName = null;
  try {
    if (image) storedName = await eventImageService.write(image.buffer, image.extension);
    const event = await eventFormRepository.createWithDetails(
      pieces(value, storedName, image?.mimeType),
      organizer.id,
    );
    await notifySafely(notifySubscribers(event));
    return event;
  } catch (error) {
    if (storedName) await eventImageService.remove(storedName);
    throw error;
  }
}

async function update(id, value, image, organizer) {
  assertOrganizer(organizer);
  const current = await eventFormRepository.findOwnedDetail(id, organizer.id);
  if (!current) throw httpError(404, 'Event not found');

  let storedName = null;
  try {
    if (image) storedName = await eventImageService.write(image.buffer, image.extension);
    const nextImageFile = image ? storedName : (value.removeImage ? null : current.imageFile);
    const nextMimeType = image ? image.mimeType : (value.removeImage ? null : current.imageMimeType);
    const result = await eventFormRepository.updateWithDetails(
      current.id,
      organizer.id,
      pieces(value, nextImageFile, nextMimeType),
    );
    if (!result) throw httpError(404, 'Event not found');
    if (!result.locked) throw httpError(409, 'Only upcoming active events can be edited.');
    if (result.conflict) {
      throw httpError(400, `Capacity cannot be lower than ${result.activeSeats} reserved seats.`);
    }
    if (current.imageFile && current.imageFile !== nextImageFile) {
      await eventImageService.remove(current.imageFile);
    }
    return result.event;
  } catch (error) {
    if (storedName) await eventImageService.remove(storedName);
    throw error;
  }
}

const asDate = (value) => (value ? new Date(value).toISOString().slice(0, 10) : '');
const asTime = (value) => (value ? new Date(value).toISOString().slice(11, 16) : '');

function toForm(event, req) {
  const venue = event.eventVenue || {};
  const ticket = event.eventTicket || {};
  const settings = event.registrationSettings || {};
  const venueType = venue.venueType || event.venueType || 'PHYSICAL';
  return {
    id: event.id,
    title: event.title,
    description: event.description,
    category: event.eventCategory || 'OTHER',
    capacity: event.capacity,
    startDate: asDate(event.eventDate),
    startTime: asTime(event.eventDate),
    endDate: asDate(event.endAt || event.eventDate),
    endTime: asTime(event.endAt || event.eventDate),
    registrationDeadlineDate: asDate(event.registrationDeadline),
    registrationDeadlineTime: asTime(event.registrationDeadline),
    timezoneOffset: '+00:00',
    venueType,
    venueName: venue.venueName || event.venueName || '',
    address: venue.address || event.address || '',
    city: venue.city || event.city || '',
    state: venue.state || '',
    postalCode: venue.postalCode || '',
    meetingPlatform: venue.meetingPlatform || 'OTHER',
    meetingUrl: venue.meetingUrl || '',
    meetingInstructions: venue.meetingInstructions || '',
    ticketType: ticket.ticketType || event.ticketAccess || 'FREE',
    price: ticket.price != null ? Number(ticket.price) : Number(event.amountPerPerson || 0),
    currency: ticket.currency || 'INR',
    minQuantity: ticket.minQuantity || 1,
    maxQuantity: ticket.maxQuantity || 1,
    enableOnlineRegistration: settings.enableOnlineRegistration ?? true,
    requireOrganizerApproval: settings.requireOrganizerApproval ?? false,
    allowRegistrationCancellation: settings.allowRegistrationCancellation ?? true,
    enableWaitlist: settings.enableWaitlist ?? false,
    sendRegistrationConfirmationEmail: settings.sendRegistrationConfirmationEmail ?? true,
    acceptTermsAndConditions: settings.acceptTermsAndConditions ?? event.termsAccepted,
    visibility: event.visibility || 'PUBLIC',
    // Use the public static URL: an <img> cannot attach the organizer's bearer
    // token, so the authenticated organizer endpoint is not usable here.
    imageUrl: assetUrl(req, event.imageFile ? `${eventImageService.STATIC_PREFIX}/${event.imageFile}` : null),
    hasImage: Boolean(event.imageFile),
  };
}

async function get(id, organizer, req) {
  assertOrganizer(organizer);
  const event = await eventFormRepository.findOwnedDetail(id, organizer.id);
  if (!event) throw httpError(404, 'Event not found');
  return toForm(event, req);
}

async function image(id, organizer) {
  assertOrganizer(organizer);
  const event = await eventFormRepository.findImageName(id, organizer.id);
  if (!event?.imageFile) throw httpError(404, 'Event image not found');
  const stored = await eventImageService.read(event.imageFile);
  if (!stored) throw httpError(404, 'Event image not found');
  return stored;
}

async function publicImage(id) {
  const event = await eventFormRepository.findPublicImage(id);
  if (!event?.imageFile) throw httpError(404, 'Event image not found');
  const stored = await eventImageService.read(event.imageFile);
  if (!stored) throw httpError(404, 'Event image not found');
  return stored;
}

async function remove(id, organizer) {
  assertOrganizer(organizer);
  // eventService.remove owns cover cleanup for both hard deletes and
  // cancellations, so this path never leaves an orphaned static asset.
  return eventService.remove(id, organizer);
}

module.exports = { create, update, get, image, publicImage, remove, pieces, toForm };
