'use strict';

const registrationService = require('../services/registrationService');
const ticketArtifacts = require('../utils/ticketArtifacts');
const {
  registrationListQuerySchema,
  directRegistrationSchema,
  registrationCreateSchema,
  attendeeQuerySchema,
} = require('../validators');
const { participantInput } = require('../utils/participantInput');

async function create(req, res, next) {
  try {
    const body = directRegistrationSchema.parse(req.body || {});
    const result = await registrationService.create(
      req.params.eventId,
      req.user,
      participantInput(req.user, body),
      { quantity: body.quantity },
    );
    res.status(201).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

async function createFromBody(req, res, next) {
  try {
    const body = registrationCreateSchema.parse(req.body || {});
    const result = await registrationService.create(
      body.eventId,
      req.user,
      participantInput(req.user, body),
      { quantity: body.quantity },
    );
    res.status(201).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

async function mine(req, res, next) {
  try {
    res.json({ success: true, data: await registrationService.mine(req.user, registrationListQuerySchema.parse(req.query)) });
  } catch (error) {
    next(error);
  }
}

async function organizerParticipants(req, res, next) {
  try {
    res.json({ success: true, data: await registrationService.organizerParticipants(req.user, attendeeQuerySchema.parse(req.query)) });
  } catch (error) {
    next(error);
  }
}

async function exportOrganizerParticipants(req, res, next) {
  try {
    const rows = await registrationService.exportOrganizerParticipants(req.user, attendeeQuerySchema.parse(req.query));
    const cell = (value) => {
      const text = value == null ? '' : String(value);
      return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    const columns = [
      ['Registration ID', 'registrationNumber'],
      ['Participant', 'participantName'],
      ['Email', 'participantEmail'],
      ['Phone', 'mobile'],
      ['Event', 'event.title'],
      ['Event date', 'event.eventDate'],
      ['Ticket category', 'ticketCategoryName'],
      ['Quantity', 'quantity'],
      ['Total', 'totalAmount'],
      ['Payment method', 'paymentMethod'],
      ['Payment status', 'paymentStatus'],
      ['Registration status', 'status'],
      ['Attendance', 'attendance'],
      ['Registered at', 'registeredAt'],
    ];
    const get = (row, path) => path.split('.').reduce((value, key) => value?.[key], row);
    const lines = [
      columns.map(([label]) => cell(label)).join(','),
      ...rows.map((row) => columns.map(([, path]) => cell(get(row, path))).join(',')),
    ];
    res.type('text/csv').set('Content-Disposition', 'attachment; filename="eventora-participants.csv"').send(`\uFEFF${lines.join('\r\n')}`);
  } catch (error) {
    next(error);
  }
}

async function collectVenuePayment(req, res, next) {
  try {
    const registration = await registrationService.collectVenuePayment(req.params.registrationId, req.user);
    res.json({ success: true, data: { registration }, message: 'Venue payment marked as collected.' });
  } catch (error) {
    next(error);
  }
}

async function confirmationPdf(req, res, next) {
  try {
    const { registration, tickets } = await registrationService.detail(req.params.registrationId, req.user);
    const firstTicket = tickets[0];
    const pdf = await ticketArtifacts.renderConfirmationPdf({
      eventTitle: registration.event?.title,
      eventDate: registration.event?.eventDate,
      venue: registration.event?.venueName,
      location: registration.event?.location,
      attendeeName: registration.participantName,
      registrationNumber: registration.registrationNumber,
      ticketCategory: registration.ticketCategoryName,
      quantity: registration.quantity,
      total: registration.totalAmount,
      paymentMethod: registration.paymentMethod,
      paymentStatus: registration.paymentStatus,
      registeredAt: registration.registeredAt,
    });
    res.type('application/pdf')
      .set('Content-Disposition', `attachment; filename="${registration.registrationNumber || firstTicket?.ticketNumber || 'registration'}-confirmation.pdf"`)
      .send(pdf);
  } catch (error) {
    next(error);
  }
}

async function detail(req, res, next) {
  try {
    res.json({ success: true, data: await registrationService.detail(req.params.registrationId, req.user) });
  } catch (error) {
    next(error);
  }
}

async function cancel(req, res, next) {
  try {
    const registration = await registrationService.cancel(req.params.registrationId, req.user, req.body?.cancellationReason);
    res.json({ success: true, data: { registration } });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  create,
  createFromBody,
  mine,
  detail,
  organizerParticipants,
  exportOrganizerParticipants,
  collectVenuePayment,
  confirmationPdf,
  cancel,
};
