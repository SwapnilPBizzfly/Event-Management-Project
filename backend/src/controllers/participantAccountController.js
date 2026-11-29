'use strict';

const service = require('../services/participantAccountService');
const {
  profileUpdateSchema,
  passwordChangeSchema,
  preferencesSchema,
  notificationPreferencesSchema,
  sessionIdSchema,
  privacyRequestSchema,
  passwordConfirmation,
  twoFactorCodeSchema,
  twoFactorDisableSchema,
  twoFactorRecoverySchema,
} = require('../validators');

const run = (handler) => async (req, res, next) => {
  try {
    await handler(req, res);
  } catch (error) {
    next(error);
  }
};

const getProfile = run(async (req, res) => {
  res.json({ success: true, data: { profile: await service.getProfile(req.user) } });
});

const updateProfile = run(async (req, res) => {
  const body = profileUpdateSchema.parse(req.body || {});
  res.json({ success: true, data: { profile: await service.updateProfile(req.user, body) } });
});

const changePassword = run(async (req, res) => {
  const body = passwordChangeSchema.parse(req.body || {});
  res.json({ success: true, data: await service.changePassword(req.user, body) });
});

const getSessions = run(async (req, res) => {
  res.json({ success: true, data: await service.getSessions(req.user, req) });
});

const logout = run(async (req, res) => {
  res.json({ success: true, data: await service.logout(req.user, req) });
});

const revokeSession = run(async (req, res) => {
  const { id } = sessionIdSchema.parse(req.params);
  res.json({ success: true, data: await service.revokeSession(req.user, req, id) });
});

const revokeOtherSessions = run(async (req, res) => {
  res.json({ success: true, data: await service.revokeOtherSessions(req.user, req) });
});

const getNotificationPreferences = run(async (req, res) => {
  res.json({ success: true, data: await service.getNotificationPreferences(req.user) });
});

const updateNotificationPreferences = run(async (req, res) => {
  const body = notificationPreferencesSchema.parse(req.body || {});
  res.json({ success: true, data: await service.updateNotificationPreferences(req.user, body) });
});

const getPreferences = run(async (req, res) => {
  res.json({ success: true, data: await service.getPreferences(req.user) });
});

const updatePreferences = run(async (req, res) => {
  const body = preferencesSchema.parse(req.body || {});
  res.json({ success: true, data: await service.updatePreferences(req.user, body) });
});

const exportData = run(async (req, res) => {
  const body = privacyRequestSchema.parse(req.body || {});
  res.json({ success: true, data: await service.exportData(req.user, body) });
});

const deactivationRequest = run(async (req, res) => {
  const body = privacyRequestSchema.parse(req.body || {});
  res.json({ success: true, data: await service.createPrivacyRequest(req.user, 'DEACTIVATION', body) });
});

const deletionRequest = run(async (req, res) => {
  const body = privacyRequestSchema.parse(req.body || {});
  res.json({ success: true, data: await service.createPrivacyRequest(req.user, 'DELETION', body) });
});

const listPrivacyRequests = run(async (req, res) => {
  res.json({ success: true, data: await service.listPrivacyRequests(req.user) });
});

const getTwoFactor = run(async (req, res) => {
  res.json({ success: true, data: await service.getTwoFactor(req.user) });
});

const setupTwoFactor = run(async (req, res) => {
  const body = passwordConfirmation.parse(req.body || {});
  res.json({ success: true, data: await service.setupTwoFactor(req.user, body) });
});

const verifyTwoFactor = run(async (req, res) => {
  const body = twoFactorCodeSchema.parse(req.body || {});
  res.json({ success: true, data: await service.verifyTwoFactor(req.user, body.code) });
});

const disableTwoFactor = run(async (req, res) => {
  const body = twoFactorDisableSchema.parse(req.body || {});
  res.json({ success: true, data: await service.disableTwoFactor(req.user, body) });
});

const regenerateRecoveryCodes = run(async (req, res) => {
  const body = twoFactorDisableSchema.parse(req.body || {});
  res.json({ success: true, data: await service.regenerateRecoveryCodes(req.user, body) });
});

const recoverTwoFactor = run(async (req, res) => {
  const body = twoFactorRecoverySchema.parse(req.body || {});
  res.json({ success: true, data: await service.recoverTwoFactor(req.user, body) });
});

module.exports = {
  getProfile,
  updateProfile,
  changePassword,
  getSessions,
  logout,
  revokeSession,
  revokeOtherSessions,
  getNotificationPreferences,
  updateNotificationPreferences,
  getPreferences,
  updatePreferences,
  exportData,
  deactivationRequest,
  deletionRequest,
  listPrivacyRequests,
  getTwoFactor,
  setupTwoFactor,
  verifyTwoFactor,
  disableTwoFactor,
  regenerateRecoveryCodes,
  recoverTwoFactor,
};
