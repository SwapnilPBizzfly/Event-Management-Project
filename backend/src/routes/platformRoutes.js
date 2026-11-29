'use strict';

const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const { authenticate } = require('../middleware/authMiddleware');
const { allowRoles } = require('../middleware/roleMiddleware');
const { uuidParam } = require('../validators/validateUuid');
const notificationController = require('../controllers/notificationController');
const controller = require('../controllers/platformController');
const profilePhotoController = require('../controllers/profilePhotoController');
const organizationController = require('../controllers/organizationController');
const organizerAccountController = require('../controllers/organizerAccountController');

// Integration tests exercise many writes in a single minute from one IP.
// Keep the production guard strict without making the suite order-dependent.
const sensitiveWriteLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: process.env.NODE_ENV === 'test' ? 1000 : 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
});

router.use(authenticate);

router.get('/search', controller.search);
router.get('/participant/dashboard', allowRoles('PARTICIPANT'), controller.participantDashboard);
router.get('/organizer/history', allowRoles('ORGANIZER'), controller.organizerHistory);

const notificationRoles = allowRoles('ORGANIZER', 'PARTICIPANT');

router.get('/notifications/unread-count', notificationRoles, notificationController.unread);
router.patch('/notifications/read-all', notificationRoles, sensitiveWriteLimit, notificationController.markAllRead);
router.post('/notifications/bulk-read', notificationRoles, sensitiveWriteLimit, notificationController.bulkRead);
router.delete('/notifications/bulk-delete', notificationRoles, sensitiveWriteLimit, notificationController.bulkDelete);
router.get('/notifications', notificationRoles, notificationController.list);
router.patch('/notifications/:id/read', notificationRoles, sensitiveWriteLimit, uuidParam('id'), notificationController.markRead);
router.patch('/notifications/:id/unread', notificationRoles, sensitiveWriteLimit, uuidParam('id'), notificationController.markUnread);
router.delete('/notifications/:id', notificationRoles, sensitiveWriteLimit, uuidParam('id'), notificationController.remove);

router.get('/organizer/subscribers', allowRoles('ORGANIZER'), controller.subscribers);
router.get('/subscriptions', allowRoles('PARTICIPANT'), controller.getSubscription);
router.post('/subscriptions', sensitiveWriteLimit, allowRoles('PARTICIPANT'), controller.subscribe);
router.delete('/subscriptions', sensitiveWriteLimit, allowRoles('PARTICIPANT'), controller.unsubscribe);

router.post('/feedback', sensitiveWriteLimit, allowRoles('PARTICIPANT'), controller.createFeedback);

router.get('/profile', controller.getProfile);
router.put('/profile', sensitiveWriteLimit, controller.updateProfile);
router.get('/profile/overview', controller.getProfileOverview);
router.get('/profile/export', controller.exportAccountData);
router.put('/profile/password', sensitiveWriteLimit, controller.changePassword);
router.get('/profile/photo', profilePhotoController.get);
router.post('/profile/photo', sensitiveWriteLimit, profilePhotoController.upload);
router.delete('/profile/photo', sensitiveWriteLimit, profilePhotoController.remove);

// Organization data and logo are organizer-only.
router.get('/organization', allowRoles('ORGANIZER'), organizationController.get);
router.put('/organization', sensitiveWriteLimit, allowRoles('ORGANIZER'), organizationController.update);
router.get('/organization/logo', allowRoles('ORGANIZER'), organizationController.getLogo);
router.post('/organization/logo', sensitiveWriteLimit, allowRoles('ORGANIZER'), organizationController.uploadLogo);
router.delete('/organization/logo', sensitiveWriteLimit, allowRoles('ORGANIZER'), organizationController.removeLogo);

router.get('/settings/preferences', controller.getPreferences);
router.put('/settings/preferences', sensitiveWriteLimit, controller.updatePreferences);

// Organizer account security and privacy. All identity comes from the token.
router.get('/organizer/account/security', allowRoles('ORGANIZER'), organizerAccountController.securityOverview);
router.get('/organizer/account/sessions', allowRoles('ORGANIZER'), organizerAccountController.listSessions);
router.delete('/organizer/account/sessions', sensitiveWriteLimit, allowRoles('ORGANIZER'), organizerAccountController.revokeOtherSessions);
router.post('/organizer/account/logout', sensitiveWriteLimit, allowRoles('ORGANIZER'), organizerAccountController.logout);
router.delete('/organizer/account/sessions/:id', sensitiveWriteLimit, allowRoles('ORGANIZER'), uuidParam('id'), organizerAccountController.revokeSession);
router.get('/organizer/account/two-factor', allowRoles('ORGANIZER'), organizerAccountController.twoFactorStatus);
router.post('/organizer/account/two-factor/setup', sensitiveWriteLimit, allowRoles('ORGANIZER'), organizerAccountController.setupTwoFactor);
router.post('/organizer/account/two-factor/verify', sensitiveWriteLimit, allowRoles('ORGANIZER'), organizerAccountController.verifyTwoFactor);
router.post('/organizer/account/two-factor/disable', sensitiveWriteLimit, allowRoles('ORGANIZER'), organizerAccountController.disableTwoFactor);
router.post('/organizer/account/two-factor/recovery-codes', sensitiveWriteLimit, allowRoles('ORGANIZER'), organizerAccountController.regenerateRecoveryCodes);
router.post('/organizer/account/two-factor/recovery', sensitiveWriteLimit, allowRoles('ORGANIZER'), organizerAccountController.recoverTwoFactor);
router.get('/organizer/account/notification-preferences', allowRoles('ORGANIZER'), organizerAccountController.getNotificationPreferences);
router.put('/organizer/account/notification-preferences', sensitiveWriteLimit, allowRoles('ORGANIZER'), organizerAccountController.updateNotificationPreferences);
router.get('/organizer/account/privacy', allowRoles('ORGANIZER'), organizerAccountController.privacyOverview);
router.post('/organizer/account/privacy/export', sensitiveWriteLimit, allowRoles('ORGANIZER'), organizerAccountController.requestExport);
router.post('/organizer/account/privacy/deactivate', sensitiveWriteLimit, allowRoles('ORGANIZER'), organizerAccountController.requestDeactivation);
router.post('/organizer/account/privacy/delete', sensitiveWriteLimit, allowRoles('ORGANIZER'), organizerAccountController.requestDeletion);

router.get('/organizer/feedback', allowRoles('ORGANIZER'), controller.getFeedback);
router.patch('/organizer/events/:id/attendance/:registrationId', allowRoles('ORGANIZER'), uuidParam('id'), uuidParam('registrationId'), controller.updateAttendance);

module.exports = router;
