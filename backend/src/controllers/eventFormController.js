'use strict';

const eventFormService = require('../services/eventFormService');
const eventImageService = require('../services/eventImageService');
const { eventFormSchema } = require('../validators/eventFormSchema');

async function create(req, res, next) {
  try {
    const { fields, image } = await eventImageService.prepare(req);
    const value = eventFormSchema.parse(fields);
    const event = await eventFormService.create(value, image, req.user);
    res.status(201).json({
      success: true,
      data: { event: eventFormService.toForm(event, req) },
      message: 'Event created successfully.',
    });
  } catch (error) {
    next(error);
  }
}

async function get(req, res, next) {
  try {
    res.json({ success: true, data: { event: await eventFormService.get(req.params.id, req.user, req) } });
  } catch (error) {
    next(error);
  }
}

async function update(req, res, next) {
  try {
    const { fields, image } = await eventImageService.prepare(req);
    const value = eventFormSchema.parse(fields);
    const event = await eventFormService.update(req.params.id, value, image, req.user);
    res.json({
      success: true,
      data: { event: eventFormService.toForm(event, req) },
      message: 'Event updated successfully.',
    });
  } catch (error) {
    next(error);
  }
}

async function remove(req, res, next) {
  try {
    const result = await eventFormService.remove(req.params.id, req.user);
    res.json({ success: true, data: result || null, message: result?.deleted ? 'Event deleted' : 'Event cancelled' });
  } catch (error) {
    next(error);
  }
}

async function image(req, res, next) {
  try {
    const stored = await eventFormService.image(req.params.id, req.user);
    res.set('Cache-Control', 'private, no-store');
    res.type(stored.mimeType).send(stored.bytes);
  } catch (error) {
    next(error);
  }
}

async function publicImage(req, res, next) {
  try {
    const stored = await eventFormService.publicImage(req.params.id);
    res.set('Cache-Control', 'public, max-age=3600');
    // Helmet's default same-origin CORP would block a plain cross-origin <img>.
    res.set('Cross-Origin-Resource-Policy', 'cross-origin');
    res.type(stored.mimeType).send(stored.bytes);
  } catch (error) {
    next(error);
  }
}

module.exports = { create, get, update, remove, image, publicImage };
