'use strict';

const bcrypt = require('bcryptjs');
const eventRepository = require('../repositories/eventRepository');
const registrationRepository = require('../repositories/registrationRepository');
const activityLogRepository = require('../repositories/activityLogRepository');
const subscriptionRepository = require('../repositories/subscriptionRepository');
const userRepository = require('../repositories/userRepository');
const preferenceRepository = require('../repositories/preferenceRepository');
const feedbackRepository = require('../repositories/feedbackRepository');
const notificationService = require('./notificationService');
const { prisma } = require('../config/prisma');
const { httpError } = require('../utils/httpError');
const { notifySafely } = require('../utils/notify');
const { derivedStatus } = require('./organizerService');

async function search(user, query) {
  const q = String(query.q || '').trim();
  if (q.length > 100) throw httpError(400, 'Search text must be 100 characters or fewer.');
  if (q.length < 2) return { events: [], registrations: [], history: [] };

  const contains = { contains: q, mode: 'insensitive' };
  if (user.role === 'ADMIN') {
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
        { adminId: user.id, OR: [{ action: contains }, { description: contains }] },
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

async function participantDashboard(user) {
  const registrations = await registrationRepository.findForParticipantDashboard(user.id);
  const now = new Date();
  const ended = (registration) => (registration.event.endAt || registration.event.eventDate) <= now;
  return {
    counts: {
      myRegistrations: registrations.filter((row) => row.status === 'REGISTERED' && !ended(row) && row.event.status !== 'CANCELLED').length,
      completedEvents: registrations.filter((row) => row.status === 'REGISTERED' && row.attendance === 'ATTENDED' && ended(row)).length,
      cancelledEvents: registrations.filter((row) => row.status === 'CANCELLED').length,
      missedEvents: registrations.filter((row) => row.status === 'REGISTERED' && ended(row) && row.attendance !== 'ATTENDED' && row.event.status !== 'CANCELLED').length,
    },
  };
}

async function organizerHistory(user, query = {}) {
  const now = new Date();
  const [activities, events] = await Promise.all([
    activityLogRepository.findMany({ adminId: user.id }, 500),
    eventRepository.findForOrganizerHistory(user.id),
  ]);
  const eventDetails = (event) => ({
    eventId: event.id,
    eventTitle: event.title,
    eventType: event.eventType,
    location: event.location,
    venue: event.venueName,
    city: event.city,
    eventStatus: derivedStatus(event, now),
  });
  const sortedByTitle = [...events].sort((a, b) => b.title.length - a.title.length);
  const enriched = activities.map((row) => {
    const event = sortedByTitle.find((item) => row.description.includes(item.title));
    return event ? { ...row, ...eventDetails(event) } : row;
  });
  const ended = events
    .filter((event) => event.status !== 'CANCELLED' && (event.endAt || event.eventDate) <= now)
    .map((event) => ({
      id: `ended-${event.id}`,
      action: 'EVENT_ENDED',
      description: `Event ${event.title} ended at ${event.venueName || event.location}.`,
      createdAt: event.endAt || event.eventDate,
      ...eventDetails(event),
    }));
  const q = String(query.q || '').toLowerCase();
  const from = query.startDate ? new Date(query.startDate) : null;
  const to = query.endDate ? new Date(`${String(query.endDate).slice(0, 10)}T23:59:59.999`) : null;
  const filtered = [...enriched, ...ended]
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .filter((row) => {
      const created = new Date(row.createdAt);
      const text = `${row.action} ${row.description} ${row.eventTitle || ''}`.toLowerCase();
      return (!q || text.includes(q))
        && (!from || created >= from)
        && (!to || created <= to)
        && (!query.eventType || String(row.eventType || '').toLowerCase().includes(String(query.eventType).toLowerCase()))
        && (!query.location || String(row.location || '').toLowerCase().includes(String(query.location).toLowerCase()))
        && (!query.venue || String(row.venue || '').toLowerCase().includes(String(query.venue).toLowerCase()))
        && (!query.status || row.eventStatus === query.status);
    });
  const page = Number(query.page || 1);
  const limit = Number(query.limit || 100);
  return {
    activities: filtered.slice((page - 1) * limit, page * limit),
    pagination: { page, limit, total: filtered.length },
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
        action: 'PARTICIPANT_SUBSCRIBED',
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
          action: 'PARTICIPANT_UNSUBSCRIBED',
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
  const { photoUrl, ...safeProfile } = profile;
  return { ...safeProfile, hasPhoto: Boolean(photoUrl) };
}

async function updateProfile(user, body) {
  const { name, mobile } = body || {};
  if (
    typeof name !== 'string'
    || name.trim().length < 2
    || name.trim().length > 100
    || (mobile != null && (typeof mobile !== 'string' || mobile.length > 30))
  ) {
    throw httpError(400, 'Enter a valid name and mobile number.');
  }
  await userRepository.updatePublic(
    user.id,
    { name: name.trim(), mobile: mobile?.trim() || null },
  );
  return getProfile(user);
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
  if (await bcrypt.compare(newPassword, stored.password)) {
    throw httpError(400, 'Choose a password different from your current one.');
  }
  await userRepository.update(user.id, { password: await bcrypt.hash(newPassword, 12) });
}

const preferenceFields = ['theme', 'notifyEvents', 'notifyRegistrations', 'notifyReminders', 'notifySystem'];
const preferenceView = (preferences) => Object.fromEntries(
  preferenceFields.map((field) => [field, preferences?.[field] ?? (field === 'theme' ? 'light' : true)]),
);

async function getPreferences(user) {
  return preferenceView(await preferenceRepository.findByUser(user.id));
}

async function updatePreferences(user, body) {
  const data = {};
  if (body.theme !== undefined) {
    if (!['light', 'dark'].includes(body.theme)) throw httpError(400, 'Theme must be light or dark.');
    data.theme = body.theme;
  }
  for (const field of ['notifyEvents', 'notifyRegistrations', 'notifyReminders', 'notifySystem']) {
    if (body[field] === undefined) continue;
    if (typeof body[field] !== 'boolean') throw httpError(400, `${field} must be true or false.`);
    data[field] = body[field];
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
        action: 'ATTENDANCE_UPDATED',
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

module.exports = {
  search,
  participantDashboard,
  organizerHistory,
  getSubscription,
  subscribe,
  unsubscribe,
  getProfile,
  updateProfile,
  changePassword,
  getPreferences,
  updatePreferences,
  createFeedback,
  getFeedback,
  updateAttendance,
};
