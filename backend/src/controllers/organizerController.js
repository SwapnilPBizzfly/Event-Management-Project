'use strict';

const organizerService = require('../services/organizerService');
const { organizerEventQuerySchema, dashboardQuerySchema } = require('../validators');

async function listEvents(req, res, next) {
  try {
    res.json({ success: true, data: await organizerService.listEvents(organizerEventQuerySchema.parse(req.query), req.user, req) });
  } catch (error) {
    next(error);
  }
}

async function dashboard(req, res, next) {
  try {
    const query = dashboardQuerySchema.parse(req.query || {});
    const data = await organizerService.dashboard(req.user, query, req);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

module.exports = { listEvents, dashboard };
