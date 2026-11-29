'use strict';

const authService = require('../services/authService');
const { registrationSchema, loginSchema, organizerRegistrationSchema } = require('../validators');

async function register(req, res, next) {
  try {
    const user = await authService.register(registrationSchema.parse(req.body));
    res.status(201).json({ success: true, data: { user } });
  } catch (error) {
    next(error);
  }
}

async function registerOrganizer(req, res, next) {
  try {
    const user = await authService.registerOrganizer(organizerRegistrationSchema.parse(req.body));
    res.status(201).json({
      success: true,
      data: { user },
      message: 'Organizer application received. You can log in after a super admin approves it.',
    });
  } catch (error) {
    next(error);
  }
}

async function login(req, res, next) {
  try {
    const data = await authService.login(loginSchema.parse(req.body));
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

function me(req, res) {
  res.json({ success: true, data: { user: req.user } });
}

module.exports = { register, registerOrganizer, login, me };
