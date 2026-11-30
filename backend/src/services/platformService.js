'use strict';

const bcrypt = require('bcryptjs');
const eventRepository = require('../repositories/eventRepository');
const registrationRepository = require('../repositories/registrationRepository');
const activityLogRepository = require('../repositories/activityLogRepository');
const subscriptionRepository = require('../repositories/subscriptionRepository');
const userRepository = require('../repositories/userRepository');
const preferenceRepository = require('../repositories/preferenceRepository');
const organizationRepository = require('../repositories/organizationRepository');
const feedbackRepository = require('../repositories/feedbackRepository');
const notificationService = require('./notificationService');
const { prisma } = require('../config/prisma');
const { httpError } = require('../utils/httpError');
const { notifySafely } = require('../utils/notify');
const { isOrganizer } = require('../utils/roles');

// Organizer authorization goes through the shared two-role helper.
const commonProfileFields = ['bio'];
const organizerProfileFields = ['designation', 'location', 'website', 'linkedinUrl', 'twitterUrl', 'instagramUrl', 'facebookUrl'];
const participantProfileFields = ['dateOfBirth', 'city', 'state', 'countryName'];
const profileWriteDenyList = ['role', 'isActive', 'email', 'password', 'photoUrl', 'twoFactorSecret', 'twoFactorEnabledAt', 'organizerStatus', 'organizerApprovedAt', 'organizerApprovedById', 'id', 'userId'];

const booleanPreferenceFields = [
  'compactLayout', 'sidebarCollapsed', 'emailNotifications', 'inAppNotifications', 'notifyEvents',
  'notifyRegistrations', 'notifyReminders', 'notifySystem', 'paymentNotifications',
  'securityAlerts', 'promotionalAnnouncements', 'dataProcessingConsent',
  'accountClosureRequested', 'registrationAutoConfirm', 'registrationOpen',
  'payoutEnabled', 'transactionAlerts', 'registrationConfirmations', 'ticketNotifications',
  'registrationConfirmation', 'eventUpdates', 'eventCancellation', 'eventReminders',
  'upcomingEventReminders', 'ticketConfirmation', 'ticketUpdates', 'ticketCancellation',
  'paymentSuccessful', 'paymentFailed', 'refundUpdates', 'loginAlerts',
  'importantAnnouncements',
  'eventsEmail', 'eventsInApp', 'ticketsEmail', 'ticketsInApp',
  'paymentsEmail', 'paymentsInApp', 'accountEmail', 'accountInApp',
  'remindersEmail', 'remindersInApp', 'promotionsEmail', 'promotionsInApp',
  'transactionalEmail', 'transactionalInApp', 'securityEmail', 'securityInApp',
];

// These notices are contractual/security critical. They are always stored as
// enabled regardless of what a preference form submits.
const mandatoryPreferenceFields = [
  'transactionalEmail', 'transactionalInApp', 'securityEmail', 'securityInApp',
  'registrationConfirmation', 'ticketConfirmation', 'paymentSuccessful',
  'paymentFailed', 'refundUpdates', 'loginAlerts',
];
const organizerPreferenceFields = [
  'defaultEventCategory', 'defaultEventVisibility', 'registrationAutoConfirm',
  'registrationOpen', 'reminderLeadHours', 'defaultTicketKind', 'defaultTicketPrice',
  'payoutEnabled', 'payoutMethod', 'transactionAlerts',
];
const participantPreferenceFields = [
  'preferredCategories', 'preferredLocations', 'registrationConfirmations', 'ticketNotifications',
];
const preferenceDefaults = {
  theme: 'light',
  compactLayout: false,
  language: 'en',
  timezone: 'UTC',
  dateFormat: 'DD/MM/YYYY',
  timeFormat: '12h',
  currency: 'INR',
  sidebarCollapsed: false,
  emailNotifications: true,
  inAppNotifications: true,
  notifyEvents: true,
  notifyRegistrations: true,
  notifyReminders: true,
  notifySystem: true,
  paymentNotifications: true,
  securityAlerts: true,
  promotionalAnnouncements: false,
  profileVisibility: 'PRIVATE',
  communicationPreferences: null,
  dataProcessingConsent: true,
  accountClosureRequested: false,
  closureReason: null,
  defaultEventCategory: null,
  defaultEventVisibility: 'PUBLIC',
  registrationAutoConfirm: true,
  registrationOpen: true,
  reminderLeadHours: 24,
  defaultTicketKind: 'STANDARD',
  defaultTicketPrice: null,
  payoutEnabled: false,
  payoutMethod: null,
  transactionAlerts: true,
  preferredCategories: null,
  preferredLocations: null,
  registrationConfirmations: true,
  ticketNotifications: true,
  registrationConfirmation: true,
  eventUpdates: true,
  eventCancellation: true,
  eventReminders: true,
  upcomingEventReminders: true,
  ticketConfirmation: true,
  ticketUpdates: true,
  ticketCancellation: true,
  paymentSuccessful: true,
  paymentFailed: true,
  refundUpdates: true,
  loginAlerts: true,
  importantAnnouncements: false,
  eventsEmail: true,
  eventsInApp: true,
  ticketsEmail: true,
  ticketsInApp: true,
  paymentsEmail: true,
  paymentsInApp: true,
  accountEmail: true,
  accountInApp: true,
  remindersEmail: true,
  remindersInApp: true,
  promotionsEmail: false,
  promotionsInApp: false,
  transactionalEmail: true,
  transactionalInApp: true,
  securityEmail: true,
  securityInApp: true,
};
const preferenceFields = Object.keys(preferenceDefaults);
const preferenceWriteDenyList = ['role', 'userId', 'id', 'updatedAt'];

async function search(user, query) {
  const q = String(query.q || '').trim();
  if (q.length > 100) throw httpError(400, 'Search text must be 100 characters or fewer.');
  if (q.length < 2) return { events: [], registrations: [], history: [] };

  const contains = { contains: q, mode: 'insensitive' };
  if (isOrganizer(user.role)) {
    const [events, registrations, history] = await Promise.all([
      eventRepository.findForSearch({
        organizerId: user.id,
        OR: [{ title: contains }, { description: contains }, { eventType: contains }, { location: contains }, { venueName: contains }, { city: contains }],
      }),
      registrationRepository.findForSearch(
        {
          event: { organizerId: user.id },
          OR: [
            { firstName: contains },
            { lastName: contains },
            { emailSnapshot: contains },
            { mobile: contains },
            { organization: contains },
            { designation: contains },
            { event: { title: contains } },
          ],
        },
        8,
        { id: true, eventId: true, firstName: true, lastName: true, emailSnapshot: true, event: { select: { title: true } } },
      ),
      activityLogRepository.search(
        { adminId: user.id, isTestData: false, OR: [{ activityType: contains }, { action: contains }, { description: contains }] },
        8,
        { id: true, action: true, description: true, createdAt: true },
      ),
    ]);
    return { events, registrations, history };
  }
  if (user.role !== 'PARTICIPANT') throw httpError(403, 'This account role is not enabled.');

  const registrationSearch = [
    { firstName: contains },
    { lastName: contains },
    { emailSnapshot: contains },
    { attendance: contains },
    { event: { title: contains } },
  ];
  if (['REGISTERED', 'CANCELLED'].includes(q.toUpperCase())) registrationSearch.push({ status: q.toUpperCase() });
  const [events, registrations] = await Promise.all([
    eventRepository.findForSearch({
      eventDate: { gt: new Date() },
      status: { in: ['APPROVED', 'PUBLISHED'] },
      OR: [{ title: contains }, { description: contains }, { eventType: contains }, { location: contains }, { venueName: contains }, { city: contains }],
    }),
    registrationRepository.findForSearch(
      { participantId: user.id, OR: registrationSearch },
      8,
      { id: true, eventId: true, status: true, attendance: true, registeredAt: true, event: { select: { title: true } } },
    ),
  ]);
  const history = registrations.map((row) => ({
    id: row.id,
    action: `REGISTRATION_${row.status}`,
    description: `${row.event.title} · ${row.status}${row.attendance ? ` · ${row.attendance}` : ''}`,
    createdAt: row.registeredAt,
    eventId: row.eventId,
  }));
  return { events, registrations, history };
}

function compactDashboardRegistration(row) {
  const event = row.event || {};
  return {
    id: row.id,
    status: row.status,
    attendance: row.attendance,
    registeredAt: row.registeredAt,
    firstName: row.firstName,
    lastName: row.lastName,
    emailSnapshot: row.emailSnapshot,
    event: {
      id: event.id,
      title: event.title,
      eventDate: event.eventDate,
      endAt: event.endAt,
      eventType: event.eventType,
      venueName: event.venueName,
      location: event.location,
      city: event.city,
      status: event.status,
      registrationDeadline: event.registrationDeadline,
    },
  };
}

async function participantDashboard(user) {
  const now = new Date();
  const [registrations, profile, inbox] = await Promise.all([
    registrationRepository.findForParticipantDashboard(user.id),
    getProfile(user),
    notificationService.list(user.id, { page: 1, limit: 4, sort: 'newest' })
      .catch(() => ({ notifications: [], stats: { unread: 0 } })),
  ]);

  const ended = (registration) => new Date(registration.event.endAt || registration.event.eventDate) <= now;
  const counts = {
    totalRegistrations: registrations.filter((row) => row.status === 'REGISTERED').length,
    myRegistrations: registrations.filter((row) => row.status === 'REGISTERED' && !ended(row) && row.event.status !== 'CANCELLED').length,
    completedEvents: registrations.filter((row) => row.status === 'REGISTERED' && row.attendance === 'ATTENDED' && ended(row)).length,
    cancelledEvents: registrations.filter((row) => row.status === 'CANCELLED').length,
    missedEvents: registrations.filter((row) => row.status === 'REGISTERED' && ended(row) && row.attendance !== 'ATTENDED' && row.event.status !== 'CANCELLED').length,
  };

  const upcomingRegistrations = registrations
    .filter((row) => row.status === 'REGISTERED' && row.event.status !== 'CANCELLED' && !ended(row))
    .sort((a, b) => new Date(a.event.eventDate) - new Date(b.event.eventDate))
    .slice(0, 3)
    .map(compactDashboardRegistration);

  return {
    profile,
    counts,
    attendance: {
      attended: counts.completedEvents,
      upcoming: counts.myRegistrations,
      missed: counts.missedEvents,
      cancelled: counts.cancelledEvents,
      total: registrations.length,
    },
    unreadCount: inbox.stats.unread,
    notifications: inbox.notifications,
    upcomingRegistrations,
    recentRegistrations: registrations.slice(0, 6).map(compactDashboardRegistration),
  };
}

function historyBoundary(value, endOfDay = false) {
  if (!value) return null;
  const text = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return new Date(`${text}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}Z`);
  }
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function serializeHistoryActivity(row) {
  const activityType = row.activityType || row.action;
  return {
    id: row.id,
    activityId: row.id,
    actorId: row.actorId || row.adminId || null,
    actorName: row.actor?.name || row.admin?.name || 'System',
    actorRole: row.actorRole || row.actor?.role || row.admin?.role || 'SYSTEM',
    eventId: row.eventId || null,
    eventTitle: row.event?.title || null,
    eventType: row.event?.eventType || null,
    eventLocation: row.event?.location || null,
    eventVenue: row.event?.venueName || null,
    registrationId: row.registrationId || null,
    registrationNumber: row.registration?.registrationNumber || null,
    orderId: row.orderId || null,
    orderNumber: row.order?.orderNumber || null,
    paymentId: row.paymentId || null,
    paymentReference: row.payment?.gatewayPaymentId || null,
    activityType,
    action: row.action || activityType,
    description: row.description,
    status: row.status || 'UPDATED',
    createdAt: row.createdAt,
    metadata: row.metadata || null,
  };
}

async function organizerHistory(user, query = {}) {
  const page = Number(query.page || 1);
  const limit = Number(query.limit || 20);
  const filters = {
    organizerId: user.id,
    search: query.search || query.q || '',
    eventId: query.eventId || '',
    activityType: query.activityType || '',
    status: query.status || '',
    from: historyBoundary(query.startDate),
    to: historyBoundary(query.endDate, true),
    includeTestData: Boolean(query.includeTestData),
    page,
    limit,
  };
  const [rows, total] = await Promise.all([
    activityLogRepository.findOrganizerHistory(filters),
    activityLogRepository.countOrganizerHistory(filters),
  ]);
  return {
    activities: rows.map(serializeHistoryActivity),
    pagination: {
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    },
  };
}

async function getSubscription(user) {
  const subscription = await subscriptionRepository.findByUser(user.id);
  return { subscribed: Boolean(subscription) };
}

async function subscribe(user) {
  await prisma.$transaction(async (tx) => {
    await subscriptionRepository.upsert(user.id, tx);
    const organizer = await userRepository.findActiveOrganizer(tx);
    if (!organizer) return;
    await activityLogRepository.create(
      {
        adminId: organizer.id,
        actorId: user.id,
        actorRole: user.role,
        action: 'PARTICIPANT_SUBSCRIBED',
        activityType: 'PARTICIPANT_SUBSCRIBED',
        description: `${user.name} subscribed to new event alerts.`,
      },
      tx,
    );
    await notificationService.createNotification(
      {
        userId: organizer.id,
        type: 'SUBSCRIPTION',
        title: 'New Event Subscriber',
        message: `${user.name} subscribed to new event alerts.`,
      },
      tx,
    );
  });
  return { subscribed: true };
}

async function unsubscribe(user) {
  const removed = await subscriptionRepository.deleteByUser(user.id);
  if (removed.count) {
    await prisma.$transaction(async (tx) => {
      const organizer = await userRepository.findActiveOrganizer(tx);
      if (!organizer) return;
      await activityLogRepository.create(
        {
          adminId: organizer.id,
          actorId: user.id,
          actorRole: user.role,
          action: 'PARTICIPANT_UNSUBSCRIBED',
          activityType: 'PARTICIPANT_UNSUBSCRIBED',
          description: `${user.name} unsubscribed from new event alerts.`,
        },
        tx,
      );
      await notificationService.createNotification(
        {
          userId: organizer.id,
          type: 'SUBSCRIPTION_CANCELLED',
          title: 'Participant Unsubscribed',
          message: `${user.name} unsubscribed from new event alerts.`,
        },
        tx,
      );
    });
  }
  return { subscribed: false };
}

async function getProfile(user) {
  const profile = await userRepository.findProfileById(user.id);
  if (!profile) return null;
  const { photoUrl, dateOfBirth, twoFactorEnabledAt, ...safeProfile } = profile;
  return {
    ...safeProfile,
    dateOfBirth: dateOfBirth ? dateOfBirth.toISOString().slice(0, 10) : null,
    roleLabel: isOrganizer(user.role) ? 'Organizer' : 'Participant',
    hasPhoto: Boolean(photoUrl),
    twoFactorEnabled: Boolean(twoFactorEnabledAt),
    verification: {
      email: Boolean(profile.emailVerifiedAt),
      phone: Boolean(profile.phoneVerifiedAt),
      twoFactor: Boolean(twoFactorEnabledAt),
    },
  };
}

async function updateProfile(user, body) {
  const input = body || {};
  const denied = profileWriteDenyList.find((field) => input[field] !== undefined);
  if (denied) throw httpError(400, `${denied} cannot be changed from the profile form.`);

  const organizerFields = organizerProfileFields.filter((field) => input[field] !== undefined);
  const participantFields = participantProfileFields.filter((field) => input[field] !== undefined);
  if (!isOrganizer(user.role) && organizerFields.length) {
    throw httpError(403, 'Organizer profile fields are only available to organizers.');
  }
  if (user.role !== 'PARTICIPANT' && participantFields.length) {
    throw httpError(403, 'Participant profile fields are only available to participants.');
  }

  const { name, mobile } = input;
  if (
    typeof name !== 'string'
    || name.trim().length < 2
    || name.trim().length > 100
    || (mobile != null && (typeof mobile !== 'string' || mobile.length > 30))
  ) {
    throw httpError(400, 'Enter a valid name and mobile number.');
  }

  const data = { name: name.trim(), mobile: mobile?.trim() || null };
  for (const field of commonProfileFields) {
    if (input[field] !== undefined) data[field] = input[field];
  }
  for (const field of organizerFields) data[field] = input[field];
  for (const field of participantFields) {
    if (field === 'dateOfBirth') {
      data.dateOfBirth = input.dateOfBirth ? new Date(`${String(input.dateOfBirth).slice(0, 10)}T00:00:00.000Z`) : null;
    } else if (field === 'countryName') {
      data.country = input.countryName;
    } else {
      data[field] = input[field];
    }
  }

  await userRepository.update(user.id, data);
  return getProfile(user);
}

async function getProfileOverview(user) {
  if (isOrganizer(user.role)) {
    const [totalEventsCreated, totalParticipants, owner] = await Promise.all([
      prisma.event.count({ where: { organizerId: user.id } }),
      prisma.registration.count({ where: { event: { organizerId: user.id }, status: 'REGISTERED' } }),
      userRepository.findById(user.id),
    ]);
    return {
      totalEventsCreated,
      totalParticipants,
      verificationStatus: owner?.organizerStatus || (owner?.isActive ? 'APPROVED' : 'PENDING'),
      accountCreatedAt: owner?.createdAt || null,
    };
  }
  if (user.role === 'PARTICIPANT') {
    const [registrations, owner] = await Promise.all([
      prisma.registration.findMany({
        where: { participantId: user.id },
        select: { status: true, attendance: true, registeredAt: true, event: { select: { eventDate: true, endAt: true, status: true } } },
      }),
      userRepository.findById(user.id),
    ]);
    const now = Date.now();
    const ended = (row) => new Date(row.event.endAt || row.event.eventDate).getTime() <= now;
    return {
      totalRegistrations: registrations.length,
      upcomingEvents: registrations.filter((row) => row.status === 'REGISTERED' && row.event.status !== 'CANCELLED' && !ended(row)).length,
      completedEvents: registrations.filter((row) => row.status === 'REGISTERED' && row.attendance === 'ATTENDED' && ended(row)).length,
      cancelledRegistrations: registrations.filter((row) => row.status === 'CANCELLED').length,
      accountCreatedAt: owner?.createdAt || null,
    };
  }
  throw httpError(403, 'This account role is not enabled.');
}

async function exportAccountData(user) {
  const [profile, preferences] = await Promise.all([
    getProfile(user),
    getPreferences(user),
  ]);
  const payload = { exportedAt: new Date().toISOString(), profile, preferences };
  if (isOrganizer(user.role)) {
    const [organization, events] = await Promise.all([
      organizationRepository.getByUser(user.id),
      prisma.event.findMany({ where: { organizerId: user.id }, select: { id: true, title: true, eventDate: true, status: true, createdAt: true } }),
    ]);
    payload.organization = organization;
    payload.events = events;
  } else if (user.role === 'PARTICIPANT') {
    payload.registrations = await prisma.registration.findMany({
      where: { participantId: user.id },
      select: { id: true, eventId: true, status: true, attendance: true, registeredAt: true, cancelledAt: true },
    });
  }
  return payload;
}

async function changePassword(user, body) {
  const { currentPassword, newPassword } = body || {};
  if (
    typeof currentPassword !== 'string'
    || !currentPassword
    || typeof newPassword !== 'string'
    || newPassword.length < 8
    || newPassword.length > 100
  ) {
    throw httpError(400, 'Enter your current password and a new password of at least 8 characters.');
  }
  const stored = await userRepository.findById(user.id);
  if (!stored || !(await bcrypt.compare(currentPassword, stored.password))) {
    throw httpError(400, 'Your current password is incorrect.');
  }
  const history = await prisma.passwordHistory.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: 'desc' },
    take: 5,
    select: { passwordHash: true },
  });
  for (const hash of [stored.password, ...history.map((row) => row.passwordHash)]) {
    if (await bcrypt.compare(newPassword, hash)) {
      throw httpError(400, 'Choose a password you have not used recently.');
    }
  }
  const passwordHash = await bcrypt.hash(newPassword, 12);
  await prisma.$transaction(async (tx) => {
    await userRepository.update(user.id, { password: passwordHash }, tx);
    // Keep the outgoing hash as well as the new one so an immediate switch
    // back to the previous password is rejected on the next change.
    await tx.passwordHistory.createMany({
      data: [
        { userId: user.id, passwordHash: stored.password },
        { userId: user.id, passwordHash },
      ],
    });
    // Every existing token carries the old password fingerprint, so all
    // sessions are revoked explicitly as well as being rejected by auth.
    await tx.userSession.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  });
}

const preferenceView = (preferences) => Object.fromEntries(
  preferenceFields.map((field) => {
    const value = preferences?.[field] ?? preferenceDefaults[field];
    return [field, field === 'defaultTicketPrice' && value != null ? Number(value) : value];
  }),
);

async function getPreferences(user) {
  return preferenceView(await preferenceRepository.findByUser(user.id));
}

async function updatePreferences(user, body) {
  const input = body || {};
  const denied = preferenceWriteDenyList.find((field) => input[field] !== undefined);
  if (denied) throw httpError(400, `${denied} cannot be changed from preference forms.`);

  const organizerFields = organizerPreferenceFields.filter((field) => input[field] !== undefined);
  const participantFields = participantPreferenceFields.filter((field) => input[field] !== undefined);
  if (!isOrganizer(user.role) && organizerFields.length) {
    throw httpError(403, 'Organizer preferences are available to organizers only.');
  }
  if (user.role !== 'PARTICIPANT' && participantFields.length) {
    throw httpError(403, 'Participant preferences are available to participants only.');
  }

  const data = {};
  for (const field of preferenceFields) {
    if (input[field] === undefined) continue;
    const submitted = input[field];
    const value = mandatoryPreferenceFields.includes(field) ? true : submitted;
    if (booleanPreferenceFields.includes(field) && typeof value !== 'boolean') {
      throw httpError(400, `${field} must be true or false.`);
    }
    if (field === 'reminderLeadHours' && (!Number.isInteger(value) || value < 1 || value > 168)) {
      throw httpError(400, 'Reminder lead time must be between 1 and 168 hours.');
    }
    if (field === 'timezone' && typeof value === 'string') {
      try {
        new Intl.DateTimeFormat('en', { timeZone: value });
      } catch {
        throw httpError(400, 'Choose a valid IANA timezone.');
      }
    }
    data[field] = value;
  }
  return preferenceView(await preferenceRepository.upsert(user.id, data));
}

async function createFeedback(user, body) {
  const registration = await registrationRepository.findForFeedback(body.eventId, user.id);
  if (!registration) throw httpError(404, 'Register for this event before leaving feedback.');
  const event = registration.event;
  const endsAt = new Date(event.endAt || event.eventDate);
  if (endsAt > new Date()) throw httpError(400, 'Feedback can be submitted after the event ends.');
  if (await feedbackRepository.findForParticipant(body.eventId, user.id)) {
    throw httpError(409, 'You have already submitted feedback for this event.');
  }
  const feedback = await feedbackRepository.create({
    eventId: body.eventId,
    userId: user.id,
    content: body.content,
    rating: body.rating ?? null,
  });
  await notifySafely(notificationService.createNotification({
    userId: event.organizerId,
    eventId: event.id,
    type: 'SYSTEM',
    title: 'New Feedback',
    message: `${user.name} left feedback for ${event.title}.`,
  }));
  return feedback;
}

function getFeedback(user) {
  return feedbackRepository.findForOrganizer(user.id);
}

async function updateAttendance(user, params, body) {
  const attendance = body.attendance;
  if (!['ATTENDED', 'NOT_ATTENDED'].includes(attendance)) throw httpError(400, 'Invalid attendance status.');
  const registration = await registrationRepository.findForAttendance(
    params.registrationId,
    params.id,
    user.id,
  );
  if (!registration) throw httpError(404, 'Registration not found.');
  return prisma.$transaction(async (tx) => {
    const updated = await registrationRepository.updateAttendance(tx, registration.id, attendance);
    await activityLogRepository.create(
      {
        adminId: user.id,
        actorId: user.id,
        actorRole: user.role,
        eventId: registration.eventId,
        registrationId: registration.id,
        action: 'ATTENDANCE_UPDATED',
        activityType: attendance === 'ATTENDED' ? 'ATTENDANCE_MARKED' : 'ATTENDANCE_NOT_MARKED',
        status: attendance === 'ATTENDED' ? 'ATTENDED' : 'NOT ATTENDED',
        description: `Marked ${registration.firstName} ${registration.lastName} as ${attendance} for ${registration.event.title}.`,
      },
      tx,
    );
    await notificationService.createNotification(
      {
        userId: registration.participantId,
        eventId: registration.eventId,
        registrationId: registration.id,
        type: 'ATTENDANCE_UPDATE',
        title: 'Attendance updated',
        message: `Your attendance for ${registration.event.title} is now ${attendance.toLowerCase().replace('_', ' ')}.`,
      },
      tx,
    );
    return updated;
  });
}

async function subscribers(user) {
  if (!isOrganizer(user?.role)) throw httpError(403, 'Only organizers can view subscribers');
  const rows = await subscriptionRepository.findWithUsers();
  return {
    subscribers: rows.map((row) => ({
      userId: row.userId,
      name: row.user?.name || 'Participant',
      email: row.user?.email || '',
      subscribedAt: row.createdAt,
    })),
  };
}

module.exports = {
  search,
  participantDashboard,
  organizerHistory,
  getSubscription,
  subscribe,
  unsubscribe,
  subscribers,
  getProfile,
  updateProfile,
  getProfileOverview,
  exportAccountData,
  changePassword,
  getPreferences,
  updatePreferences,
  createFeedback,
  getFeedback,
  updateAttendance,
};
