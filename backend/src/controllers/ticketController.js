'use strict';

const { ticketSchema } = require('../validators');
const ticketService = require('../services/ticketService');

async function listPublic(req, res, next) {
  try {
    res.json({ success: true, data: { tickets: await ticketService.listPublic(req.params.eventId) } });
  } catch (error) { next(error); }
}

async function listOwned(req, res, next) {
  try {
    res.json({ success: true, data: { tickets: await ticketService.listOwned(req.params.eventId, req.user.id) } });
  } catch (error) { next(error); }
}

async function create(req, res, next) {
  try {
    const input = ticketSchema.parse(req.body);
    const ticket = await ticketService.create(req.params.eventId, req.user.id, input);
    res.status(201).json({ success: true, data: { ticket }, message: 'Ticket category created.' });
  } catch (error) { next(error); }
}

async function update(req, res, next) {
  try {
    const input = ticketSchema.parse(req.body);
    const ticket = await ticketService.update(req.params.eventId, req.params.ticketId, req.user.id, input);
    res.json({ success: true, data: { ticket }, message: 'Ticket category updated.' });
  } catch (error) { next(error); }
}

async function remove(req, res, next) {
  try {
    const data = await ticketService.remove(req.params.eventId, req.params.ticketId, req.user.id);
    res.json({ success: true, data, message: 'Ticket category deleted.' });
  } catch (error) { next(error); }
}

module.exports = { listPublic, listOwned, create, update, remove };
