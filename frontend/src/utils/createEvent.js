// Single source of truth for the Create Event form on the client. The backend
// mirrors these rules in backend/src/validators/eventFormSchema.js.
export const EVENT_CATEGORIES = [
  { value: 'WORKSHOP', label: 'Workshop' },
  { value: 'CONFERENCE', label: 'Conference' },
  { value: 'MEETUP', label: 'Meetup' },
  { value: 'SEMINAR', label: 'Seminar' },
  { value: 'CONCERT', label: 'Concert' },
  { value: 'WEBINAR', label: 'Webinar' },
  { value: 'SPORTS', label: 'Sports' },
  { value: 'NETWORKING', label: 'Networking' },
  { value: 'OTHER', label: 'Other' },
];

export const VENUE_TYPES = [
  { value: 'PHYSICAL', label: 'Physical', description: 'An in-person venue with a full address.' },
  { value: 'ONLINE', label: 'Online', description: 'A virtual meeting with a secure link.' },
  { value: 'HYBRID', label: 'Hybrid', description: 'Both an in-person venue and an online meeting.' },
];

export const MEETING_PLATFORMS = [
  { value: 'ZOOM', label: 'Zoom' },
  { value: 'GOOGLE_MEET', label: 'Google Meet' },
  { value: 'MICROSOFT_TEAMS', label: 'Microsoft Teams' },
  { value: 'WEBEX', label: 'Webex' },
  { value: 'OTHER', label: 'Other platform' },
];

export const TICKET_TYPES = [
  { value: 'FREE', label: 'Free', description: 'No ticket price. Registration is open at no cost.' },
  { value: 'PAID', label: 'Paid', description: 'Set a price, currency and per-order quantity limits.' },
];

export const CURRENCIES = [
  { value: 'INR', label: 'INR — Indian Rupee' },
  { value: 'USD', label: 'USD — US Dollar' },
  { value: 'EUR', label: 'EUR — Euro' },
  { value: 'GBP', label: 'GBP — British Pound' },
];

export const VISIBILITIES = [
  { value: 'PUBLIC', label: 'Public', description: 'Listed in search and on the public events page.' },
  { value: 'PRIVATE', label: 'Private', description: 'Only people you invite can discover this event.' },
  { value: 'UNLISTED', label: 'Unlisted', description: 'Hidden from search, but anyone with the link can view it.' },
];

export const REGISTRATION_SETTINGS = [
  { name: 'enableOnlineRegistration', label: 'Enable online registration', description: 'Allow participants to register from the event page.' },
  { name: 'requireOrganizerApproval', label: 'Require organizer approval', description: 'Review each registration before it is confirmed.' },
  { name: 'allowRegistrationCancellation', label: 'Allow registration cancellation', description: 'Let participants cancel their own registration.' },
  { name: 'enableWaitlist', label: 'Enable waitlist', description: 'Collect interest when the event reaches capacity.' },
  { name: 'sendRegistrationConfirmationEmail', label: 'Send confirmation email', description: 'Email a confirmation when a registration is accepted.' },
  { name: 'acceptTermsAndConditions', label: 'Accept terms and conditions', description: 'Required before an event can be published.' },
];

export const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
export const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export function createEmptyEventForm() {
  return {
    title: '',
    description: '',
    category: '',
    image: null,
    imageUrl: null,
    removeImage: false,
    capacity: '',
    startDate: '',
    startTime: '09:00',
    endDate: '',
    endTime: '17:00',
    registrationDeadlineDate: '',
    registrationDeadlineTime: '17:00',
    venueType: 'PHYSICAL',
    venueName: '',
    address: '',
    city: '',
    state: '',
    postalCode: '',
    meetingPlatform: 'ZOOM',
    meetingUrl: '',
    meetingInstructions: '',
    ticketType: 'FREE',
    price: '',
    currency: 'INR',
    minQuantity: '1',
    maxQuantity: '1',
    enableOnlineRegistration: true,
    requireOrganizerApproval: false,
    allowRegistrationCancellation: true,
    enableWaitlist: false,
    sendRegistrationConfirmationEmail: true,
    acceptTermsAndConditions: false,
    visibility: 'PUBLIC',
  };
}

const trim = (value) => String(value ?? '').trim();
const validDate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};
const validTime = (value) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(value || ''));

export function combineDateTime(date, time) {
  if (!validDate(date) || !validTime(time)) return null;
  const parsed = new Date(`${date}T${time}:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

// Send the wall-clock offset for the chosen start time so the server can build
// the same UTC instant without depending on the API host's timezone.
export function timezoneOffsetFor(date, time) {
  const parsed = combineDateTime(date, time);
  if (!parsed) return '+00:00';
  const minutes = -parsed.getTimezoneOffset();
  const sign = minutes >= 0 ? '+' : '-';
  const absolute = Math.abs(minutes);
  return `${sign}${String(Math.floor(absolute / 60)).padStart(2, '0')}:${String(absolute % 60).padStart(2, '0')}`;
}

export function validateImageFile(file) {
  if (!file) return '';
  if (!ACCEPTED_IMAGE_TYPES.includes(String(file.type || '').toLowerCase())) {
    return 'Choose a JPG, PNG or WebP image.';
  }
  if (!file.size) return 'The selected image is empty.';
  if (file.size > MAX_IMAGE_SIZE) return 'Image must be 5 MB or smaller.';
  return '';
}

function validateMeetingUrl(value) {
  if (!/^https:\/\//i.test(value)) return false;
  try {
    return Boolean(new URL(value).hostname) && value.length <= 2048;
  } catch {
    return false;
  }
}

export function validateCreateEvent(form) {
  const errors = {};
  const title = trim(form.title);
  const description = trim(form.description);

  if (!title) errors.title = 'Event title is required.';
  else if (title.length > 160) errors.title = 'Event title must be 160 characters or fewer.';

  if (!description) errors.description = 'Event description is required.';
  else if (description.length > 5000) errors.description = 'Event description must be 5000 characters or fewer.';

  if (!form.category) errors.category = 'Choose an event category.';

  const capacity = Number(form.capacity);
  if (form.capacity === '' || !Number.isInteger(capacity) || capacity < 1 || capacity > 100000) {
    errors.capacity = 'Capacity must be a positive whole number.';
  }

  const start = combineDateTime(form.startDate, form.startTime);
  const end = combineDateTime(form.endDate, form.endTime);
  const deadline = combineDateTime(form.registrationDeadlineDate, form.registrationDeadlineTime);
  const now = Date.now();

  if (!form.startDate || !form.startTime) errors.startDate = 'Start date and time are required.';
  else if (!start) errors.startDate = 'Enter a valid start date and time.';
  else if (start.getTime() <= now) errors.startDate = 'Event start must be in the future.';

  if (!form.endDate || !form.endTime) errors.endDate = 'End date and time are required.';
  else if (!end) errors.endDate = 'Enter a valid end date and time.';
  else if (start && end <= start) errors.endDate = 'Event end must be after the start.';

  if (!form.registrationDeadlineDate || !form.registrationDeadlineTime) {
    errors.registrationDeadlineDate = 'Registration deadline is required.';
  } else if (!deadline) {
    errors.registrationDeadlineDate = 'Enter a valid registration deadline.';
  } else if (deadline.getTime() <= now) {
    errors.registrationDeadlineDate = 'Registration deadline cannot be in the past.';
  } else if (start && deadline >= start) {
    errors.registrationDeadlineDate = 'Registration deadline must be before the event starts.';
  }

  const needsVenue = form.venueType === 'PHYSICAL' || form.venueType === 'HYBRID';
  const needsMeeting = form.venueType === 'ONLINE' || form.venueType === 'HYBRID';
  if (!form.venueType) errors.venueType = 'Choose a venue type.';
  if (needsVenue) {
    if (!trim(form.venueName)) errors.venueName = 'Venue name is required.';
    if (!trim(form.address)) errors.address = 'Complete address is required.';
    if (!trim(form.city)) errors.city = 'City is required.';
    if (!trim(form.state)) errors.state = 'State is required.';
    if (!trim(form.postalCode)) errors.postalCode = 'Postal code is required.';
  }
  if (needsMeeting) {
    if (!trim(form.meetingUrl)) errors.meetingUrl = 'Meeting URL is required.';
    else if (!validateMeetingUrl(trim(form.meetingUrl))) errors.meetingUrl = 'Enter a valid HTTPS meeting URL.';
  }

  if (!form.ticketType) errors.ticketType = 'Choose a ticket type.';
  if (form.ticketType === 'PAID') {
    const price = Number(form.price);
    if (form.price === '' || !Number.isFinite(price) || price <= 0) {
      errors.price = 'Enter a price greater than zero.';
    } else if (price > 1000000) {
      errors.price = 'Price must be 1,000,000 or less.';
    }
    const min = Number(form.minQuantity);
    const max = Number(form.maxQuantity);
    if (!Number.isInteger(min) || min < 1 || min > 100000) errors.minQuantity = 'Minimum quantity must be at least 1.';
    if (!Number.isInteger(max) || max < 1 || max > 100000) errors.maxQuantity = 'Maximum quantity must be at least 1.';
    else if (!errors.minQuantity && max < min) errors.maxQuantity = 'Maximum must be greater than or equal to minimum.';
  }

  if (!form.acceptTermsAndConditions) {
    errors.acceptTermsAndConditions = 'You must accept the terms and conditions.';
  }
  if (!form.visibility) errors.visibility = 'Choose a visibility option.';

  const imageError = validateImageFile(form.image);
  if (imageError) errors.image = imageError;

  return errors;
}

export function buildCreateEventPayload(form) {
  const data = new FormData();
  const fields = {
    title: trim(form.title),
    description: trim(form.description),
    category: form.category,
    capacity: String(form.capacity),
    startDate: form.startDate,
    startTime: form.startTime,
    endDate: form.endDate,
    endTime: form.endTime,
    registrationDeadlineDate: form.registrationDeadlineDate,
    registrationDeadlineTime: form.registrationDeadlineTime,
    timezoneOffset: timezoneOffsetFor(form.startDate, form.startTime),
    venueType: form.venueType,
    venueName: trim(form.venueName),
    address: trim(form.address),
    city: trim(form.city),
    state: trim(form.state),
    postalCode: trim(form.postalCode),
    meetingPlatform: form.meetingPlatform || 'OTHER',
    meetingUrl: trim(form.meetingUrl),
    meetingInstructions: trim(form.meetingInstructions),
    ticketType: form.ticketType,
    price: form.ticketType === 'FREE' ? '0' : String(form.price),
    currency: form.ticketType === 'FREE' ? 'INR' : form.currency,
    minQuantity: form.ticketType === 'FREE' ? '1' : String(form.minQuantity),
    maxQuantity: form.ticketType === 'FREE' ? '1' : String(form.maxQuantity),
    enableOnlineRegistration: String(Boolean(form.enableOnlineRegistration)),
    requireOrganizerApproval: String(Boolean(form.requireOrganizerApproval)),
    allowRegistrationCancellation: String(Boolean(form.allowRegistrationCancellation)),
    enableWaitlist: String(Boolean(form.enableWaitlist)),
    sendRegistrationConfirmationEmail: String(Boolean(form.sendRegistrationConfirmationEmail)),
    acceptTermsAndConditions: String(Boolean(form.acceptTermsAndConditions)),
    visibility: form.visibility,
    removeImage: String(Boolean(form.removeImage)),
  };
  Object.entries(fields).forEach(([key, value]) => data.append(key, value));
  if (form.image) data.append('image', form.image, form.image.name || 'event-image');
  return data;
}
