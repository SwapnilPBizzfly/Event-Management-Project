'use strict';

const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const { authenticate } = require('../middleware/authMiddleware');
const { allowRoles } = require('../middleware/roleMiddleware');
const controller = require('../controllers/participantAccountController');
const eventController = require('../controllers/eventController');
const ticketController = require('../controllers/ticketController');
const registrationController = require('../controllers/registrationController');
const checkoutController = require('../controllers/checkoutController');
const { uuidParam } = require('../validators/validateUuid');

// Sensitive account writes get their own ceiling in addition to the global
// write limiter. Tests use a high limit so many accounts can be created in a
// single run.
const sensitiveWriteLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: process.env.NODE_ENV === 'test' ? 1000 : 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
});

const participant = [authenticate, allowRoles('PARTICIPANT')];

router.use(...participant);

router.get('/profile', controller.getProfile);
router.put('/profile', sensitiveWriteLimit, controller.updateProfile);
router.put('/password', sensitiveWriteLimit, controller.changePassword);
router.put('/change-password', sensitiveWriteLimit, controller.changePassword);

router.get('/sessions', controller.getSessions);
router.post('/logout', sensitiveWriteLimit, controller.logout);
router.delete('/sessions', sensitiveWriteLimit, controller.revokeOtherSessions);
router.delete('/sessions/:id', sensitiveWriteLimit, controller.revokeSession);

router.get('/notification-preferences', controller.getNotificationPreferences);
router.put('/notification-preferences', sensitiveWriteLimit, controller.updateNotificationPreferences);

router.get('/preferences', controller.getPreferences);
router.put('/preferences', sensitiveWriteLimit, controller.updatePreferences);

router.post('/data-export', sensitiveWriteLimit, controller.exportData);
router.post('/deactivation-request', sensitiveWriteLimit, controller.deactivationRequest);
router.post('/deletion-request', sensitiveWriteLimit, controller.deletionRequest);
router.get('/privacy-requests', controller.listPrivacyRequests);

router.get('/two-factor', controller.getTwoFactor);
router.post('/two-factor/setup', sensitiveWriteLimit, controller.setupTwoFactor);
router.post('/two-factor/verify', sensitiveWriteLimit, controller.verifyTwoFactor);
router.post('/two-factor/disable', sensitiveWriteLimit, controller.disableTwoFactor);
router.post('/two-factor/recovery-codes', sensitiveWriteLimit, controller.regenerateRecoveryCodes);
router.post('/two-factor/recovery', sensitiveWriteLimit, controller.recoverTwoFactor);

// Requested participant resource paths. They reuse the public event/ticket and
// owned registration controllers; no registration or pricing rule is duplicated.
router.get('/events', eventController.list);
router.get('/events/:id', uuidParam('id'), eventController.get);
router.get('/events/:eventId/tickets', uuidParam('eventId'), ticketController.listPublic);
router.get('/registrations', registrationController.mine);
router.post('/registrations', sensitiveWriteLimit, registrationController.createFromBody);
router.get('/registrations/:registrationId', uuidParam('registrationId'), registrationController.detail);
router.post('/registrations/:registrationId/cancel', sensitiveWriteLimit, uuidParam('registrationId'), registrationController.cancel);
router.get('/payments', checkoutController.mine);

module.exports = router;
