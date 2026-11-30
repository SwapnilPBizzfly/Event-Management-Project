'use strict';

const eventService = require('../services/eventService');
const eventImageService = require('../services/eventImageService');
const { eventSchema, eventListQuerySchema, attendeeQuerySchema } = require('../validators');

async function list(req, res, next) {
  try {
    res.json({ success: true, data: await eventService.list(eventListQuerySchema.parse(req.query), req) });
  } catch (error) {
    next(error);
  }
}

async function get(req, res, next) {
  try {
    res.json({ success: true, data: { event: await eventService.get(req.params.id, req.user, req) } });
  } catch (error) {
    next(error);
  }
}

async function availability(req, res, next) {
  try {
    res.json({ success: true, data: { availability: await eventService.availability(req.params.id) } });
  } catch (error) {
    next(error);
  }
}

async function create(req, res, next) {
  try {
    const { fields, image } = await eventImageService.prepare(req);
    const event = await eventService.create(eventSchema.parse(fields), req.user, image, req);
    res.status(201).json({ success: true, data: { event } });
  } catch (error) {
    next(error);
  }
}

async function update(req, res, next) {
  try {
    const { fields, image } = await eventImageService.prepare(req);
    const event = await eventService.update(req.params.id, eventSchema.parse(fields), req.user, image, req);
    res.json({ success: true, data: { event } });
  } catch (error) {
    next(error);
  }
}

async function remove(req, res, next) {
  try {
    const result = await eventService.remove(req.params.id, req.user);
    res.json({ success: true, data: result || null, message: result?.deleted ? 'Event deleted' : 'Event cancelled' });
  } catch (error) {
    next(error);
  }
}

async function attendees(req, res, next) {
  try {
    res.json({ success: true, data: await eventService.attendees(req.params.eventId, req.user, attendeeQuerySchema.parse(req.query)) });
  } catch (error) {
    next(error);
  }
}

module.exports = { list, get, availability, create, update, remove, attendees };
