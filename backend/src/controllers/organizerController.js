'use strict';

const organizerService = require('../services/organizerService');
const { organizerEventQuerySchema } = require('../validators');

async function listEvents(req, res, next) {
  try {
    res.json({ success: true, data: await organizerService.listEvents(organizerEventQuerySchema.parse(req.query), req.user) });
  } catch (error) {
    next(error);
  }
}

async function dashboard(req, res, next) {
  try {
    res.json({ success: true, data: await organizerService.dashboard(req.user) });
  } catch (error) {
    next(error);
  }
}

module.exports = { listEvents, dashboard };
