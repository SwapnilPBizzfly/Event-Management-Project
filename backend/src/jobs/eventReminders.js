'use strict';

const eventRepository = require('../repositories/eventRepository');
const registrationRepository = require('../repositories/registrationRepository');
const notificationRepository = require('../repositories/notificationRepository');
const notificationService = require('../services/notificationService');

async function sendDueEventReminders(now = new Date()) {
  const target = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const events = await eventRepository.findReminderEvents(target);

  for (const event of events) {
    const registrations = await registrationRepository.findForEventNotifications(event.id);
    if (!registrations.length) continue;

    const alreadyNotified = await notificationRepository.findNotifiedUsers(
      event.id,
      registrations.map(({ participantId }) => participantId),
    );
    const notified = new Set(alreadyNotified.map(({ userId }) => userId));
    const data = registrations
      .filter(({ participantId }) => !notified.has(participantId))
      .map(({ id, participantId }) => ({
        userId: participantId,
        eventId: event.id,
        registrationId: id,
        type: 'EVENT_REMINDER',
        title: 'Event Reminder',
        message: `Your registered event ${event.title} starts in 24 hours at ${event.venueName || event.location}.`,
      }));
    await notificationService.createNotifications(data);
  }
}

module.exports = { sendDueEventReminders };
