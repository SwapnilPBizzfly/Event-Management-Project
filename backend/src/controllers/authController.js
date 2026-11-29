'use strict';

const authService = require('../services/authService');
const { registrationSchema, loginSchema, organizerRegistrationSchema, twoFactorLoginSchema } = require('../validators');
const { requestMeta } = require('../utils/session');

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
      message: 'Organizer account created. You can sign in now.',
    });
  } catch (error) {
    next(error);
  }
}

async function login(req, res, next) {
  try {
    const data = await authService.login(loginSchema.parse(req.body), requestMeta(req));
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

async function verifyTwoFactorLogin(req, res, next) {
  try {
    const data = await authService.verifyTwoFactorLogin(twoFactorLoginSchema.parse(req.body), requestMeta(req));
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

function me(req, res) {
  res.json({ success: true, data: { user: authService.publicUser(req.user) } });
}

module.exports = { register, registerOrganizer, login, verifyTwoFactorLogin, me };
