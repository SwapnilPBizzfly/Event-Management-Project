'use strict';

const { z } = require('zod');

const email = z.string({ error: 'Email address is required.' })
  .trim()
  .min(1, 'Email address is required.')
  .max(254, 'Email address is too long.')
  .email('Enter a valid email address.')
  .transform((value) => value.toLowerCase());

const booleanValue = z.union([
  z.boolean(),
  z.literal('true').transform(() => true),
  z.literal('false').transform(() => false),
]);

const optionalText = (max, label) => z.string()
  .trim()
  .max(max, `${label} must be ${max} characters or fewer.`)
  .optional()
  .default('');

const optionalDate = (label) => z.preprocess(
  (value) => (value === '' || value == null ? undefined : value),
  z.string().refine((value) => !Number.isNaN(new Date(value).getTime()), `${label} must be a valid date.`).optional(),
);

const optionalNullableText = (max, label) => z.preprocess(
  (value) => (value === '' || value == null ? null : value),
  z.string().trim().max(max, `${label} must be ${max} characters or fewer.`).nullable().optional(),
);

const optionalUrl = (label) => z.preprocess(
  (value) => (value === '' || value == null ? null : value),
  z.string().trim().max(2048, `${label} must be 2048 characters or fewer.`).refine((value) => {
    if (value == null) return true;
    try {
      const parsed = new URL(value);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }, `Enter a valid ${label.toLowerCase()} starting with https://`).nullable().optional(),
);

const otpCode = z.string({ error: 'Enter the 6-digit authenticator code.' })
  .trim()
  .regex(/^\d{6}$/, 'Enter the 6-digit authenticator code.');

const passwordConfirmation = z.object({
  password: z.string({ error: 'Your password is required.' }).min(1, 'Your password is required.').max(200),
});

const twoFactorLoginCode = z.string({ error: 'Enter your authenticator or recovery code.' })
  .trim()
  .refine(
    (value) => /^\d{6}$/.test(value) || /^[A-Z0-9]{5}-[A-Z0-9]{5}$/i.test(value),
    'Enter a 6-digit authenticator code or a recovery code.',
  )
  .transform((value) => value.toUpperCase());

const twoFactorLoginSchema = z.object({
  challengeToken: z.string({ error: 'Complete password verification first.' }).min(1, 'Complete password verification first.'),
  code: twoFactorLoginCode,
});

const twoFactorActionSchema = z.object({
  password: z.string({ error: 'Your password is required.' }).min(1, 'Your password is required.'),
  code: z.string({ error: 'Enter a valid authenticator or recovery code.' })
    .trim().min(6, 'Enter a valid authenticator or recovery code.').max(24, 'Enter a valid authenticator or recovery code.'),
});

const organizerPrivacyRequestSchema = z.object({
  type: z.enum(['DATA_EXPORT', 'DEACTIVATION', 'DELETION'], { error: 'Choose a valid privacy request.' }),
  reason: z.string().trim().max(500, 'Reason must be 500 characters or fewer.').optional().default(''),
  password: z.string({ error: 'Your password is required.' }).min(1, 'Your password is required.'),
});

const pagination = (max = 100, defaultLimit = 100) => ({
  page: z.coerce.number().int('Page must be a whole number.').min(1, 'Page must be positive.').default(1),
  limit: z.coerce.number().int('Limit must be a whole number.').min(1, 'Limit must be positive.').max(max, `Limit must be at most ${max}.`).default(defaultLimit),
});

// Keep in sync with COUNTRIES in frontend/src/utils/validation.js. The dial
// code is stripped before checking national-number length so both the full
// international number and the national number are accepted.
const phoneRules = new Map([
  ['AU', { name: 'Australia', dial: '61', min: 9, max: 9 }],
  ['BR', { name: 'Brazil', dial: '55', min: 10, max: 11 }],
  ['CA', { name: 'Canada', dial: '1', min: 10, max: 10 }],
  ['DE', { name: 'Germany', dial: '49', min: 8, max: 11 }],
  ['FR', { name: 'France', dial: '33', min: 9, max: 9 }],
  ['IN', { name: 'India', dial: '91', min: 10, max: 10 }],
  ['JP', { name: 'Japan', dial: '81', min: 9, max: 10 }],
  ['NL', { name: 'Netherlands', dial: '31', min: 9, max: 9 }],
  ['SG', { name: 'Singapore', dial: '65', min: 8, max: 8 }],
  ['ZA', { name: 'South Africa', dial: '27', min: 9, max: 9 }],
  ['AE', { name: 'United Arab Emirates', dial: '971', min: 8, max: 9 }],
  ['GB', { name: 'United Kingdom', dial: '44', min: 9, max: 10 }],
  ['US', { name: 'United States', dial: '1', min: 10, max: 10 }],
]);

const countryCode = z.string().trim().length(2, 'Choose a valid country.')
  .optional().nullable().transform((value) => (value ? value.toUpperCase() : undefined));

function mobileIssue(value, country, { required = true } = {}) {
  const raw = String(value ?? '').trim();
  if (!raw) return required ? 'Mobile number is required.' : '';
  if (!/^\+?[\d\s()-]{1,30}$/.test(raw)) return 'Enter a valid mobile number.';
  const digits = raw.replace(/[^\d]/g, '');
  const rule = phoneRules.get(country);
  if (!rule) return digits.length < 6 || digits.length > 30 ? 'Enter a valid mobile number.' : '';
  const national = digits.startsWith(rule.dial) ? digits.slice(rule.dial.length) : digits;
  if (national.length < rule.min || national.length > rule.max) {
    return `Enter a valid ${rule.name} number (${rule.min}–${rule.max} digits).`;
  }
  return '';
}

const registrationSchema = z.object({
  name: z.string({ error: 'Name is required.' }).trim().min(2, 'Name must be at least 2 characters.').max(100, 'Name must be 100 characters or fewer.'),
  email,
  password: z.string({ error: 'Password is required.' })
    .min(8, 'Password must be at least 8 characters.')
    .max(100, 'Password must be 100 characters or fewer.')
    .regex(/[a-z]/, 'Include at least one lowercase letter.')
    .regex(/[A-Z]/, 'Include at least one uppercase letter.')
    .regex(/\d/, 'Include at least one number.'),
});

const loginSchema = z.object({
  email,
  password: z.string({ error: 'Password is required.' }).min(1, 'Password is required.').max(100, 'Password must be 100 characters or fewer.'),
});

const participantRegistrationSchema = z.object({
  firstName: z.string({ error: 'First name is required.' }).trim().min(1, 'First name is required.').max(80, 'First name is too long.'),
  lastName: z.string({ error: 'Last name is required.' }).trim().min(1, 'Last name is required.').max(80, 'Last name is too long.'),
  email,
  mobile: z.string({ error: 'Mobile number is required.' }).trim().min(6, 'Enter a valid mobile number.').max(30, 'Mobile number is too long.'),
  country: countryCode,
  gender: z.string().trim().max(40).optional().nullable(),
  organization: z.string().trim().max(160).optional().nullable(),
  designation: z.string().trim().max(160).optional().nullable(),
  specialRequirements: z.string().trim().max(2000).optional().nullable(),
}).superRefine((value, ctx) => {
  const issue = mobileIssue(value.mobile, value.country);
  if (issue) ctx.addIssue({ code: 'custom', path: ['mobile'], message: issue });
});

const eventSchema = z.object({
  title: z.string({ error: 'Event title is required.' }).trim().min(3, 'Title must be at least 3 characters.').max(160, 'Title must be 160 characters or fewer.'),
  description: z.string({ error: 'Description is required.' }).trim().min(10, 'Description must be at least 10 characters.').max(5000, 'Description is too long.'),
  eventDate: z.string().datetime('Enter a valid event start date.'),
  endAt: z.string().datetime('Enter a valid event end date.'),
  registrationDeadline: z.string().datetime('Enter a valid registration deadline.'),
  eventType: z.string().trim().max(100).optional().nullable(),
  location: z.string({ error: 'Location is required.' }).trim().min(2, 'Location is required.').max(250, 'Location is too long.'),
  venueName: z.string().trim().max(200).optional().nullable(),
  address: z.string().trim().max(500).optional().nullable(),
  city: z.string().trim().max(120).optional().nullable(),
  reminderEnabled: booleanValue.optional().default(false),
  collectMoney: booleanValue.optional().default(false),
  removeImage: booleanValue.optional().default(false),
  amountPerPerson: z.coerce.number().min(0, 'Amount cannot be negative.').max(1000000, 'Amount is too large.').optional().nullable(),
  capacity: z.coerce.number().int('Capacity must be a whole number.').min(1, 'Capacity must be at least 1.').max(100000, 'Capacity is too large.'),
}).superRefine((value, ctx) => {
  const start = new Date(value.eventDate);
  if (Number.isNaN(start.getTime()) || start <= new Date()) {
    ctx.addIssue({ code: 'custom', path: ['eventDate'], message: 'Event date must be in the future.' });
  }
  if (new Date(value.endAt) <= start) {
    ctx.addIssue({ code: 'custom', path: ['endAt'], message: 'End time must be after start time.' });
  }
  if (new Date(value.registrationDeadline) >= start) {
    ctx.addIssue({ code: 'custom', path: ['registrationDeadline'], message: 'Registration deadline must be before event start.' });
  }
  if (value.collectMoney && value.amountPerPerson == null) {
    ctx.addIssue({ code: 'custom', path: ['amountPerPerson'], message: 'Enter the amount per person.' });
  }
});

const eventListQuerySchema = z.object({
  q: optionalText(100, 'Search text'),
  location: optionalText(100, 'Location'),
  venue: optionalText(100, 'Venue'),
  city: optionalText(100, 'City'),
  eventType: optionalText(100, 'Event type'),
  startDate: optionalDate('Start date'),
  endDate: optionalDate('End date'),
  availableOnly: booleanValue.optional().default(false),
  ...pagination(50, 12),
}).passthrough().superRefine((value, ctx) => {
  if (value.startDate && value.endDate && new Date(value.startDate) > new Date(value.endDate)) {
    ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'End date must be on or after start date.' });
  }
});

const derivedStatus = z.union([
  z.literal(''),
  z.enum(['UPCOMING', 'RUNNING', 'ENDED', 'CANCELLED']),
]);

const organizerEventQuerySchema = z.object({
  q: optionalText(100, 'Search text'),
  status: derivedStatus.optional().default(''),
  eventType: optionalText(100, 'Event type'),
  location: optionalText(100, 'Location'),
  venue: optionalText(100, 'Venue'),
  city: optionalText(100, 'City'),
  startDate: optionalDate('Start date'),
  endDate: optionalDate('End date'),
  ...pagination(),
}).passthrough().superRefine((value, ctx) => {
  if (value.startDate && value.endDate && new Date(value.startDate) > new Date(value.endDate)) {
    ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'End date must be on or after start date.' });
  }
});

const registrationPaymentStatus = z.enum(['NOT_REQUIRED', 'PENDING', 'PAID', 'FAILED', 'REFUNDED']);

const registrationListQuerySchema = z.object({
  q: optionalText(100, 'Search text'),
  status: z.union([z.literal(''), z.enum(['REGISTERED', 'CANCELLED'])]).optional().default(''),
  eventId: z.union([z.literal(''), z.uuid('Invalid event.')]).optional().default(''),
  paymentStatus: z.union([z.literal(''), registrationPaymentStatus]).optional().default(''),
  registrationId: z.union([z.literal(''), z.uuid('Invalid registration.')]).optional().default(''),
  ...pagination(),
}).passthrough();

const attendeeQuerySchema = z.object({
  q: optionalText(100, 'Search text'),
  status: z.union([z.literal(''), z.enum(['REGISTERED', 'CANCELLED'])]).optional().default(''),
  attendance: z.union([z.literal(''), z.enum(['ATTENDED', 'NOT_ATTENDED'])]).optional().default(''),
  eventId: z.union([z.literal(''), z.uuid('Invalid event.')]).optional().default(''),
  paymentStatus: z.union([z.literal(''), registrationPaymentStatus]).optional().default(''),
  registrationId: z.union([z.literal(''), z.uuid('Invalid registration.')]).optional().default(''),
  ...pagination(),
}).passthrough();

const historyQuerySchema = z.object({
  // `q` is kept as a backwards-compatible alias for older frontend bundles.
  q: optionalText(100, 'Search text'),
  search: optionalText(100, 'Search text'),
  eventId: z.union([z.literal(''), z.uuid('Invalid event.')]).optional().default(''),
  activityType: optionalText(80, 'Activity type'),
  status: optionalText(50, 'Status'),
  startDate: optionalDate('Start date'),
  endDate: optionalDate('End date'),
  includeTestData: booleanValue.optional().default(false),
  ...pagination(100, 20),
}).passthrough().superRefine((value, ctx) => {
  if (value.startDate && value.endDate && new Date(value.startDate) > new Date(value.endDate)) {
    ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'End date must be on or after start date.' });
  }
});

const searchQuerySchema = z.object({ q: optionalText(100, 'Search text') }).passthrough();

const notificationListQuerySchema = z.object({
  q: optionalText(100, 'Search text'),
  category: z.enum([
    'ALL', 'EVENT_UPDATES', 'REGISTRATIONS', 'CANCELLATIONS',
    'REMINDERS', 'SUBSCRIPTIONS', 'PAYMENTS', 'SYSTEM',
  ]).optional().default('ALL'),
  type: optionalText(60, 'Notification type'),
  status: z.enum(['ALL', 'READ', 'UNREAD']).optional().default('ALL'),
  notificationId: z.string().trim().optional().default('').refine((value) => !value || /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value), 'Invalid notification id.'),
  from: z.string().trim().max(30, 'Start date is too long.').optional().default(''),
  to: z.string().trim().max(30, 'End date is too long.').optional().default(''),
  sort: z.enum(['newest', 'oldest']).optional().default('newest'),
  ...pagination(50, 10),
}).passthrough().superRefine((value, ctx) => {
  const from = value.from ? new Date(value.from) : null;
  const to = value.to ? new Date(value.to) : null;
  if (from && Number.isNaN(from.getTime())) {
    ctx.addIssue({ code: 'custom', path: ['from'], message: 'Invalid start date.' });
  }
  if (to && Number.isNaN(to.getTime())) {
    ctx.addIssue({ code: 'custom', path: ['to'], message: 'Invalid end date.' });
  }
  if (from && to && !Number.isNaN(from.getTime()) && !Number.isNaN(to.getTime()) && from.getTime() > to.getTime()) {
    ctx.addIssue({ code: 'custom', path: ['to'], message: 'End date must be on or after start date.' });
  }
});

const profileUpdateSchema = z.object({
  name: z.string({ error: 'Name is required.' }).trim().min(2, 'Name must be at least 2 characters.').max(100, 'Name must be 100 characters or fewer.'),
  mobile: z.preprocess(
    (value) => (value === '' || value == null ? null : value),
    z.string().trim().regex(/^\+?[\d\s()-]{1,30}$/, 'Enter a valid phone number.').nullable().optional(),
  ),
  country: countryCode,
  // Organizer fields. The service rejects these for participants.
  designation: optionalNullableText(120, 'Designation'),
  location: optionalNullableText(160, 'Location'),
  bio: optionalNullableText(500, 'Bio'),
  website: optionalUrl('Website'),
  linkedinUrl: optionalUrl('LinkedIn URL'),
  twitterUrl: optionalUrl('X (Twitter) URL'),
  instagramUrl: optionalUrl('Instagram URL'),
  facebookUrl: optionalUrl('Facebook URL'),
  // Participant fields. The service rejects these for organizers.
  dateOfBirth: z.preprocess(
    (value) => (value === '' || value == null ? null : value),
    z.string().refine((value) => {
      const parsed = new Date(value);
      return !Number.isNaN(parsed.getTime()) && parsed.getTime() <= Date.now();
    }, 'Date of birth must be a valid date in the past.').nullable().optional(),
  ),
  city: optionalNullableText(120, 'City'),
  state: optionalNullableText(120, 'State'),
  countryName: optionalNullableText(80, 'Country'),
}).passthrough().superRefine((value, ctx) => {
  const issue = mobileIssue(value.mobile, value.country, { required: false });
  if (issue) ctx.addIssue({ code: 'custom', path: ['mobile'], message: issue });
});

const passwordChangeSchema = z.object({
  currentPassword: z.string({ error: 'Current password is required.' }).min(1, 'Current password is required.'),
  newPassword: z.string({ error: 'New password is required.' })
    .min(8, 'Password must be at least 8 characters.')
    .max(100, 'Password must be 100 characters or fewer.')
    .regex(/[a-z]/, 'Include at least one lowercase letter.')
    .regex(/[A-Z]/, 'Include at least one uppercase letter.')
    .regex(/\d/, 'Include at least one number.'),
}).passthrough();

const feedbackSchema = z.object({
  eventId: z.uuid('Choose a valid event.'),
  content: z.string({ error: 'Feedback is required.' }).trim().min(5, 'Write at least 5 characters.').max(2000, 'Feedback must be 2000 characters or fewer.'),
  rating: z.preprocess(
    (value) => (value === '' || value == null ? undefined : value),
    z.coerce.number().int('Rating must be a whole number.').min(1, 'Rating must be between 1 and 5.').max(5, 'Rating must be between 1 and 5.').optional(),
  ),
}).passthrough();

const preferencesSchema = z.object({
  // Appearance
  theme: z.enum(['light', 'dark', 'system'], { error: 'Theme must be light, dark or system.' }).optional(),
  compactLayout: booleanValue.optional(),
  // Account and regional display
  language: z.enum(['en', 'hi', 'mr'], { error: 'Choose English, हिन्दी or मराठी.' }).optional(),
  timezone: z.string().trim().min(1, 'Choose a timezone.').max(64, 'Timezone is too long.')
    .refine((value) => {
      try {
        new Intl.DateTimeFormat('en', { timeZone: value });
        return true;
      } catch {
        return false;
      }
    }, 'Choose a valid IANA timezone.')
    .optional(),
  dateFormat: z.enum(['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD']).optional(),
  timeFormat: z.enum(['12h', '24h']).optional(),
  currency: z.enum(['INR', 'USD', 'EUR']).optional(),
  sidebarCollapsed: booleanValue.optional(),
  // Common notifications
  emailNotifications: booleanValue.optional(),
  inAppNotifications: booleanValue.optional(),
  notifyEvents: booleanValue.optional(),
  notifyRegistrations: booleanValue.optional(),
  notifyReminders: booleanValue.optional(),
  notifySystem: booleanValue.optional(),
  paymentNotifications: booleanValue.optional(),
  securityAlerts: booleanValue.optional(),
  promotionalAnnouncements: booleanValue.optional(),
  // Privacy + data
  profileVisibility: z.enum(['PUBLIC', 'PRIVATE']).optional(),
  communicationPreferences: optionalNullableText(1000, 'Communication preferences'),
  dataProcessingConsent: booleanValue.optional(),
  accountClosureRequested: booleanValue.optional(),
  closureReason: optionalNullableText(500, 'Closure reason'),
  // Organizer-only
  defaultEventCategory: optionalNullableText(100, 'Default event category'),
  defaultEventVisibility: z.enum(['PUBLIC', 'PRIVATE']).optional(),
  registrationAutoConfirm: booleanValue.optional(),
  registrationOpen: booleanValue.optional(),
  reminderLeadHours: z.coerce.number().int('Reminder lead time must be a whole number.').min(1, 'Choose at least 1 hour.').max(168, 'Choose at most 168 hours.').optional(),
  defaultTicketKind: z.enum(['FREE', 'STANDARD', 'PREMIUM', 'VIP']).optional(),
  defaultTicketPrice: z.preprocess(
    (value) => (value === '' || value == null ? null : value),
    z.coerce.number().min(0, 'Price cannot be negative.').max(1000000, 'Price is too large.').nullable().optional(),
  ),
  payoutEnabled: booleanValue.optional(),
  payoutMethod: z.preprocess(
    (value) => (value === '' || value == null ? null : value),
    z.enum(['NONE', 'BANK', 'UPI']).nullable().optional(),
  ),
  transactionAlerts: booleanValue.optional(),
  // Participant-only
  preferredCategories: optionalNullableText(1000, 'Preferred categories'),
  preferredLocations: optionalNullableText(1000, 'Preferred locations'),
  registrationConfirmations: booleanValue.optional(),
  ticketNotifications: booleanValue.optional(),
  // Granular account notifications. Mandatory notices are forced on by the
  // service even when a client submits false.
  registrationConfirmation: booleanValue.optional(),
  eventUpdates: booleanValue.optional(),
  eventCancellation: booleanValue.optional(),
  eventReminders: booleanValue.optional(),
  upcomingEventReminders: booleanValue.optional(),
  ticketConfirmation: booleanValue.optional(),
  ticketUpdates: booleanValue.optional(),
  ticketCancellation: booleanValue.optional(),
  paymentSuccessful: booleanValue.optional(),
  paymentFailed: booleanValue.optional(),
  refundUpdates: booleanValue.optional(),
  loginAlerts: booleanValue.optional(),
  importantAnnouncements: booleanValue.optional(),
  eventsEmail: booleanValue.optional(),
  eventsInApp: booleanValue.optional(),
  ticketsEmail: booleanValue.optional(),
  ticketsInApp: booleanValue.optional(),
  paymentsEmail: booleanValue.optional(),
  paymentsInApp: booleanValue.optional(),
  accountEmail: booleanValue.optional(),
  accountInApp: booleanValue.optional(),
  remindersEmail: booleanValue.optional(),
  remindersInApp: booleanValue.optional(),
  promotionsEmail: booleanValue.optional(),
  promotionsInApp: booleanValue.optional(),
  transactionalEmail: booleanValue.optional(),
  transactionalInApp: booleanValue.optional(),
  securityEmail: booleanValue.optional(),
  securityInApp: booleanValue.optional(),
}).passthrough();

const organizationUpdateSchema = z.object({
  name: z.string({ error: 'Organization name is required.' }).trim().min(2, 'Enter the organization name.').max(160, 'Organization name is too long.'),
  email: z.preprocess(
    (value) => (value === '' || value == null ? null : value),
    z.string().trim().email('Enter a valid organization email.').max(254, 'Email address is too long.').nullable().optional(),
  ),
  contactNumber: z.preprocess(
    (value) => (value === '' || value == null ? null : value),
    z.string().trim().regex(/^\+?[\d\s()-]{1,30}$/, 'Enter a valid contact number.').nullable().optional(),
  ),
  website: z.preprocess(
    (value) => (value === '' || value == null ? null : value),
    z.string().trim().max(2048, 'Website is too long.').regex(/^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/i, 'Enter a valid website address.').nullable().optional(),
  ),
  address: optionalNullableText(500, 'Organization address'),
  description: optionalNullableText(2000, 'Organization description'),
}).passthrough();

const bulkIdsSchema = z.object({
  ids: z.array(z.uuid('Select valid notifications.')).min(1, 'Select at least one notification.').max(100, 'Select at most 100 notifications.'),
});

const attendanceParamsSchema = z.object({
  id: z.uuid('Invalid identifier.'),
  registrationId: z.uuid('Invalid identifier.'),
});

const attendanceBodySchema = z.object({
  attendance: z.enum(['ATTENDED', 'NOT_ATTENDED'], { error: 'Invalid attendance status.' }),
});

const optionalMoney = z.preprocess(
  (value) => (value === '' || value == null ? null : value),
  z.coerce.number().min(0, 'Amount cannot be negative.').max(1000000, 'Amount is too large.').nullable().optional(),
);

const optionalCount = z.preprocess(
  (value) => (value === '' || value == null ? null : value),
  z.coerce.number().int('Enter a whole number.').min(1, 'Enter a number of at least 1.').max(100000, 'Number is too large.').nullable().optional(),
);

const ticketSchema = z.object({
  name: z.string({ error: 'Ticket name is required.' }).trim().min(2, 'Name must be at least 2 characters.').max(100, 'Name is too long.'),
  code: z.string({ error: 'Ticket code is required.' }).trim().min(2, 'Code must be at least 2 characters.').max(40, 'Code is too long.')
    .regex(/^[A-Za-z0-9_-]+$/, 'Use letters, numbers, hyphens or underscores only.').transform((value) => value.toUpperCase()),
  description: z.string().trim().max(1000, 'Description is too long.').optional().nullable(),
  kind: z.enum(['FREE', 'STANDARD', 'PREMIUM', 'VIP']).optional().default('STANDARD'),
  price: optionalMoney,
  earlyBirdPrice: optionalMoney,
  earlyBirdEndsAt: optionalDate('Early-bird end date'),
  groupMinQuantity: optionalCount,
  groupPrice: optionalMoney,
  quantity: optionalCount,
  maxPerOrder: z.coerce.number().int('Enter a whole number.').min(1, 'At least 1 ticket per order.').max(50, 'At most 50 tickets per order.').default(10),
  salesStartAt: optionalDate('Sales start date'),
  salesEndAt: optionalDate('Sales end date'),
  status: z.enum(['DRAFT', 'ACTIVE', 'DISABLED']).optional().default('ACTIVE'),
  sortOrder: z.coerce.number().int().min(0).max(10000).optional().default(0),
}).superRefine((value, ctx) => {
  if (value.kind === 'FREE' && Number(value.price || 0) !== 0) {
    ctx.addIssue({ code: 'custom', path: ['price'], message: 'A free ticket must have a zero price.' });
  }
  if (value.groupMinQuantity != null && value.groupMinQuantity < 2) {
    ctx.addIssue({ code: 'custom', path: ['groupMinQuantity'], message: 'Group pricing starts at 2 tickets.' });
  }
  if (value.groupPrice != null && value.groupMinQuantity == null) {
    ctx.addIssue({ code: 'custom', path: ['groupMinQuantity'], message: 'Enter the group minimum quantity.' });
  }
  if (value.earlyBirdPrice != null && value.price != null && Number(value.earlyBirdPrice) >= Number(value.price) && Number(value.price) > 0) {
    ctx.addIssue({ code: 'custom', path: ['earlyBirdPrice'], message: 'Early-bird price must be below the standard price.' });
  }
  if (value.groupPrice != null && value.price != null && Number(value.groupPrice) >= Number(value.price) && Number(value.price) > 0) {
    ctx.addIssue({ code: 'custom', path: ['groupPrice'], message: 'Group price must be below the standard price.' });
  }
  if (value.salesStartAt && value.salesEndAt && new Date(value.salesStartAt) > new Date(value.salesEndAt)) {
    ctx.addIssue({ code: 'custom', path: ['salesEndAt'], message: 'Sales end must be after sales start.' });
  }
});

// Ticket-management payloads accept both the historic ticket-catalog field
// names and the descriptive names used by the ticket-management screen. The
// service canonicalises the aliases before this schema runs; keeping both in
// one schema means every write path is validated identically.
const ticketWriteSchema = z.object({
  name: z.string({ error: 'Ticket name is required.' })
    .trim()
    .min(2, 'Ticket name must be at least 2 characters.')
    .max(100, 'Ticket name must be 100 characters or fewer.')
    .regex(/^[\p{L}\p{N}][\p{L}\p{N} .,'&()/_-]*$/u, 'Ticket name contains unsupported characters.'),
  code: z.preprocess(
    (value) => (value === '' || value == null ? undefined : value),
    z.string().trim().min(2, 'Ticket code must be at least 2 characters.')
      .max(40, 'Ticket code must be 40 characters or fewer.')
      .regex(/^[A-Za-z0-9_-]+$/, 'Ticket code may contain letters, numbers, hyphens and underscores.')
      .transform((value) => value.toUpperCase()).optional(),
  ),
  description: optionalNullableText(1000, 'Description'),
  kind: z.enum(['FREE', 'PAID', 'STANDARD', 'PREMIUM', 'VIP']).default('STANDARD'),
  price: z.preprocess(
    (value) => (value === '' || value == null ? 0 : value),
    z.coerce.number().min(0, 'Ticket price cannot be negative.').max(1000000, 'Ticket price is too large.'),
  ),
  quantity: z.preprocess(
    (value) => (value === '' || value == null ? undefined : value),
    z.coerce.number().int('Total quantity must be a whole number.').min(1, 'Total quantity must be greater than zero.').max(100000, 'Total quantity is too large.'),
  ),
  maxPerOrder: z.preprocess(
    (value) => (value === '' || value == null ? 10 : value),
    z.coerce.number().int('Maximum tickets per participant must be a whole number.').min(1, 'Maximum tickets per participant must be at least 1.').max(100000, 'Maximum tickets per participant is too large.'),
  ),
  salesStartAt: z.preprocess(
    (value) => (value === '' || value == null ? undefined : value),
    z.coerce.date({ error: 'Sales start date is required.' }),
  ),
  salesEndAt: z.preprocess(
    (value) => (value === '' || value == null ? undefined : value),
    z.coerce.date({ error: 'Sales end date is required.' }),
  ),
  earlyBirdPrice: optionalMoney,
  earlyBirdDiscount: z.preprocess(
    (value) => (value === '' || value == null ? undefined : value),
    z.coerce.number().min(0, 'Early bird discount cannot be negative.').max(100, 'Early bird discount must be between 0 and 100.').optional(),
  ),
  earlyBirdEndsAt: optionalDate('Early bird end date'),
  groupMinQuantity: optionalCount,
  groupPrice: optionalMoney,
  groupDiscount: z.preprocess(
    (value) => (value === '' || value == null ? undefined : value),
    z.coerce.number().min(0, 'Group discount cannot be negative.').max(100, 'Group discount must be between 0 and 100.').optional(),
  ),
  status: z.enum(['ACTIVE', 'INACTIVE', 'DRAFT', 'DISABLED']).default('ACTIVE'),
  sortOrder: z.coerce.number().int().min(0).max(10000).optional().default(0),
}).superRefine((value, ctx) => {
  const isPaid = ['PAID', 'STANDARD', 'PREMIUM', 'VIP'].includes(value.kind);
  if (value.kind === 'FREE' && Number(value.price) !== 0) {
    ctx.addIssue({ code: 'custom', path: ['price'], message: 'Free tickets must be zero.' });
  }
  if (isPaid && (!Number.isFinite(Number(value.price)) || Number(value.price) <= 0)) {
    ctx.addIssue({ code: 'custom', path: ['price'], message: 'A paid ticket must have a positive price.' });
  }
  if (value.quantity != null && value.maxPerOrder > value.quantity) {
    ctx.addIssue({ code: 'custom', path: ['maxPerOrder'], message: 'Maximum tickets per participant cannot exceed the total quantity.' });
  }
  if (value.salesStartAt && value.salesEndAt && new Date(value.salesStartAt) >= new Date(value.salesEndAt)) {
    ctx.addIssue({ code: 'custom', path: ['salesEndAt'], message: 'Sales end date must be after the sales start date.' });
  }
  if (value.earlyBirdEndsAt && value.salesStartAt && new Date(value.earlyBirdEndsAt) < new Date(value.salesStartAt)) {
    ctx.addIssue({ code: 'custom', path: ['earlyBirdEndsAt'], message: 'Early bird end date must be inside the ticket sales period.' });
  }
  if (value.earlyBirdEndsAt && value.salesEndAt && new Date(value.earlyBirdEndsAt) > new Date(value.salesEndAt)) {
    ctx.addIssue({ code: 'custom', path: ['earlyBirdEndsAt'], message: 'Early bird end date must be inside the ticket sales period.' });
  }
  if (value.earlyBirdDiscount === 100 || value.groupDiscount === 100) {
    ctx.addIssue({ code: 'custom', path: [value.earlyBirdDiscount === 100 ? 'earlyBirdDiscount' : 'groupDiscount'], message: 'Discount must leave a positive ticket price.' });
  }
  if (value.earlyBirdDiscount != null && value.earlyBirdDiscount > 0 && Number(value.price) === 0) {
    ctx.addIssue({ code: 'custom', path: ['earlyBirdDiscount'], message: 'A discount cannot be applied to a free ticket.' });
  }
  if (value.groupDiscount != null && value.groupDiscount > 0 && Number(value.price) === 0) {
    ctx.addIssue({ code: 'custom', path: ['groupDiscount'], message: 'A discount cannot be applied to a free ticket.' });
  }
  if (value.earlyBirdPrice != null && Number(value.earlyBirdPrice) >= Number(value.price) && Number(value.price) > 0) {
    ctx.addIssue({ code: 'custom', path: ['earlyBirdPrice'], message: 'Early bird price must be below the standard price.' });
  }
  if (value.groupPrice != null && Number(value.groupPrice) >= Number(value.price) && Number(value.price) > 0) {
    ctx.addIssue({ code: 'custom', path: ['groupPrice'], message: 'Group price must be below the standard price.' });
  }
  if (value.groupPrice != null && value.groupMinQuantity == null) {
    ctx.addIssue({ code: 'custom', path: ['groupMinQuantity'], message: 'Enter the minimum quantity for a group discount.' });
  }
  if (value.groupMinQuantity != null && value.groupMinQuantity < 2) {
    ctx.addIssue({ code: 'custom', path: ['groupMinQuantity'], message: 'Group pricing starts at 2 tickets.' });
  }
});

const ticketStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'INACTIVE', 'DRAFT', 'DISABLED'], { error: 'Choose a valid ticket status.' }),
});

// Direct registrations (free and pay-at-venue) reserve seats immediately.
// Price and payment method are always derived by the server from the event.
const directRegistrationSchema = z.object({
  quantity: z.coerce.number().int('Quantity must be a whole number.').min(1, 'Choose at least one seat.').max(50, 'Choose at most 50 seats.').optional().default(1),
}).passthrough();

const registrationCreateSchema = directRegistrationSchema.extend({
  eventId: z.uuid('Choose a valid event.'),
});

const checkoutInputSchema = z.object({
  eventId: z.uuid('Choose a valid event.'),
  ticketCategoryId: z.uuid('Choose a valid ticket category.'),
  quantity: z.coerce.number().int('Quantity must be a whole number.').min(1, 'Choose at least one ticket.').max(50, 'Choose at most 50 tickets.'),
  idempotencyKey: z.string().trim().min(8).max(100).regex(/^[A-Za-z0-9_-]+$/, 'Invalid idempotency key.').optional(),
}).passthrough();

const verifyPaymentSchema = z.object({
  orderId: z.uuid('Invalid order.'),
  razorpayOrderId: z.string().trim().min(1).max(100),
  razorpayPaymentId: z.string().trim().min(1).max(100),
  razorpaySignature: z.string().trim().regex(/^[a-f0-9]{64}$/i, 'Invalid payment signature.'),
});

const paymentFailureSchema = z.object({
  reason: z.string().trim().max(500, 'Reason is too long.').optional().default('Payment was not completed.'),
  errorCode: z.string().trim().max(100).optional(),
  razorpayPaymentId: z.string().trim().max(100).optional(),
});

const refundRequestSchema = z.object({
  orderId: z.uuid('Choose a valid order.'),
  reason: z.string({ error: 'A refund reason is required.' }).trim().min(5, 'Explain the reason in at least 5 characters.').max(500, 'Reason is too long.'),
  amount: z.preprocess(
    (value) => (value === '' || value == null ? undefined : value),
    z.coerce.number().positive('Refund amount must be greater than zero.').optional(),
  ),
});

const paymentListQuerySchema = z.object({
  status: z.union([
    z.literal(''),
    z.enum(['ALL', 'CREATED', 'PENDING', 'PAID', 'SUCCESS', 'SUCCESSFUL', 'FAILED', 'CANCELLED', 'EXPIRED', 'REFUNDED', 'PARTIALLY_REFUNDED']),
  ]).optional().default(''),
  eventId: z.union([z.literal(''), z.uuid('Invalid event.')]).optional().default(''),
  q: optionalText(100, 'Search text'),
  search: optionalText(100, 'Search text'),
  sort: z.enum(['newest', 'oldest']).optional().default('newest'),
  from: z.union([z.literal(''), z.string().datetime()]).optional().default(''),
  to: z.union([z.literal(''), z.string().datetime()]).optional().default(''),
  ...pagination(100, 10),
}).passthrough();

// Organizer applications use the same account fields as participant signup.
// Approval metadata is assigned by the server, never by the applicant.
const organizerRegistrationSchema = registrationSchema;

// Dashboard date-range filters are optional; a malformed range must return a
// 400 with a useful message instead of throwing out of a Prisma query.
const dashboardQuerySchema = z.object({
  startDate: z.preprocess(
    (value) => (value === '' || value == null ? undefined : value),
    z.string().trim().max(40, 'Start date is too long.')
      .refine((value) => /^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isNaN(new Date(value).getTime()), 'Start date must be a valid date.')
      .optional(),
  ),
  endDate: z.preprocess(
    (value) => (value === '' || value == null ? undefined : value),
    z.string().trim().max(40, 'End date is too long.')
      .refine((value) => /^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isNaN(new Date(value).getTime()), 'End date must be a valid date.')
      .optional(),
  ),
}).refine(
  ({ startDate, endDate }) => !startDate || !endDate || new Date(startDate) <= new Date(endDate),
  { message: 'Start date must be before end date.', path: ['startDate'] },
);

const platformPaymentSettingsSchema = z.object({
  taxRate: z.coerce.number().min(0, 'Tax rate cannot be negative.').max(100, 'Tax rate must be at most 100.'),
  taxLabel: z.string().trim().max(100, 'Tax label is too long.').optional().default(''),
  gstin: z.preprocess(
    (value) => (value === '' || value == null ? null : value),
    z.string().trim().max(30, 'GSTIN is too long.').nullable().optional(),
  ),
  currency: z.enum(['INR']).optional().default('INR'),
  refundApprovalRequired: booleanValue.optional().default(true),
  orderExpiryMinutes: z.coerce.number().int().min(5, 'Order expiry must be at least 5 minutes.').max(1440, 'Order expiry is too long.'),
}).passthrough();

module.exports = {
  registrationSchema,
  loginSchema,
  participantRegistrationSchema,
  eventSchema,
  eventListQuerySchema,
  organizerEventQuerySchema,
  registrationListQuerySchema,
  attendeeQuerySchema,
  historyQuerySchema,
  searchQuerySchema,
  notificationListQuerySchema,
  profileUpdateSchema,
  passwordChangeSchema,
  feedbackSchema,
  preferencesSchema,
  organizationUpdateSchema,
  bulkIdsSchema,
  attendanceParamsSchema,
  attendanceBodySchema,
  ticketSchema,
  ticketWriteSchema,
  ticketStatusSchema,
  directRegistrationSchema,
  registrationCreateSchema,
  checkoutInputSchema,
  verifyPaymentSchema,
  paymentFailureSchema,
  refundRequestSchema,
  paymentListQuerySchema,
  organizerRegistrationSchema,
  platformPaymentSettingsSchema,
  dashboardQuerySchema,
  booleanValue,
  twoFactorLoginSchema,
  twoFactorActionSchema,
  organizerPrivacyRequestSchema,
  passwordConfirmation,
  ...require('./eventFormSchema'),
  ...require('./participantAccountSchema'),
};
