'use strict';

const service = require('../services/organizerAccountService');
const {
  passwordConfirmation,
  twoFactorCodeSchema,
  twoFactorActionSchema,
  organizerPrivacyRequestSchema,
  notificationPreferencesSchema,
  sessionIdSchema,
} = require('../validators');

const run = (handler) => async (req, res, next) => {
  try {
    const data = await handler(req);
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

const securityOverview = run(async (req) => service.securityOverview(req.user, req));
const listSessions = run(async (req) => ({ sessions: await service.listSessions(req.user, req) }));
const revokeSession = run(async (req) => service.revokeSession(req.user, req, sessionIdSchema.parse(req.params).id));
const revokeOtherSessions = run(async (req) => service.revokeOtherSessions(req.user, req));
const logout = run(async (req) => service.logout(req.user, req));
const twoFactorStatus = run(async (req) => service.twoFactorStatus(req.user));
const setupTwoFactor = run(async (req) => service.setupTwoFactor(req.user, passwordConfirmation.parse(req.body || {}).password));
const verifyTwoFactor = run(async (req) => service.verifyTwoFactor(req.user, twoFactorCodeSchema.parse(req.body || {}).code));
const disableTwoFactor = run(async (req) => {
  const { password, code } = twoFactorActionSchema.parse(req.body || {});
  return service.disableTwoFactor(req.user, password, code);
});
const regenerateRecoveryCodes = run(async (req) => {
  const { password, code } = twoFactorActionSchema.parse(req.body || {});
  return service.regenerateRecoveryCodes(req.user, password, code);
});
const getNotificationPreferences = run(async (req) => ({ categories: await service.getNotificationPreferences(req.user) }));
const updateNotificationPreferences = run(async (req) => ({
  categories: await service.updateNotificationPreferences(
    req.user,
    notificationPreferencesSchema.parse(req.body || {}),
  ),
}));
const recoverTwoFactor = run(async (req) => {
  const { password, code } = twoFactorActionSchema.parse(req.body || {});
  return service.recoverTwoFactor(req.user, password, code);
});
const privacyOverview = run(async (req) => service.privacyOverview(req.user));
const requestExport = run(async (req) => service.requestExport(req.user, organizerPrivacyRequestSchema.parse({ ...(req.body || {}), type: 'DATA_EXPORT' })));
const requestDeactivation = run(async (req) => service.createPrivacyRequest(req.user, 'DEACTIVATION', organizerPrivacyRequestSchema.parse({ ...(req.body || {}), type: 'DEACTIVATION' })));
const requestDeletion = run(async (req) => service.createPrivacyRequest(req.user, 'DELETION', organizerPrivacyRequestSchema.parse({ ...(req.body || {}), type: 'DELETION' })));

module.exports = {
  securityOverview,
  listSessions,
  revokeSession,
  revokeOtherSessions,
  logout,
  twoFactorStatus,
  setupTwoFactor,
  verifyTwoFactor,
  disableTwoFactor,
  regenerateRecoveryCodes,
  recoverTwoFactor,
  getNotificationPreferences,
  updateNotificationPreferences,
  privacyOverview,
  requestExport,
  requestDeactivation,
  requestDeletion,
};
