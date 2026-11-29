'use strict';

const registrationService = require('../services/registrationService');
const { registrationListQuerySchema } = require('../validators');
const { participantInput } = require('../utils/participantInput');

async function create(req, res, next) {
  try {
    const registration = await registrationService.create(
      req.params.eventId,
      req.user,
      participantInput(req.user, req.body),
    );
    res.status(201).json({ success: true, data: { registration } });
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

async function cancel(req, res, next) {
  try {
    const registration = await registrationService.cancel(req.params.registrationId, req.user, req.body?.cancellationReason);
    res.json({ success: true, data: { registration } });
  } catch (error) {
    next(error);
  }
}

module.exports = { create, mine, cancel };
