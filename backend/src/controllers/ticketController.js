'use strict';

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

async function detail(req, res, next) {
  try {
    const ticket = await ticketService.detail(req.params.id, req.user);
    res.json({ success: true, data: { ticket } });
  } catch (error) { next(error); }
}

async function create(req, res, next) {
  try {
    const ticket = await ticketService.create(req.params.eventId, req.user.id, req.body);
    res.status(201).json({ success: true, data: { ticket }, message: 'Ticket category created.' });
  } catch (error) { next(error); }
}

async function createFromBody(req, res, next) {
  try {
    const ticket = await ticketService.createFromBody(req.user.id, req.body);
    res.status(201).json({ success: true, data: { ticket }, message: 'Ticket category created.' });
  } catch (error) { next(error); }
}

async function update(req, res, next) {
  try {
    const ticket = await ticketService.update(req.params.eventId, req.params.ticketId, req.user.id, req.body);
    res.json({ success: true, data: { ticket }, message: 'Ticket category updated.' });
  } catch (error) { next(error); }
}

async function updateById(req, res, next) {
  try {
    const ticket = await ticketService.updateById(req.params.id, req.user.id, req.body);
    res.json({ success: true, data: { ticket }, message: 'Ticket category updated.' });
  } catch (error) { next(error); }
}

async function remove(req, res, next) {
  try {
    const data = await ticketService.remove(req.params.eventId, req.params.ticketId, req.user.id);
    res.json({ success: true, data, message: 'Ticket category deleted.' });
  } catch (error) { next(error); }
}

async function removeById(req, res, next) {
  try {
    const data = await ticketService.removeById(req.params.id, req.user.id);
    res.json({ success: true, data, message: 'Ticket category deleted.' });
  } catch (error) { next(error); }
}

async function setStatus(req, res, next) {
  try {
    const ticket = await ticketService.setStatus(req.params.id, req.user.id, req.body);
    res.json({ success: true, data: { ticket }, message: 'Ticket status updated.' });
  } catch (error) { next(error); }
}

module.exports = {
  listPublic,
  listOwned,
  detail,
  create,
  createFromBody,
  update,
  updateById,
  remove,
  removeById,
  setStatus,
};
