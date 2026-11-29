'use strict';

const rateLimit = require('express-rate-limit');
const router = require('express').Router();
const controller = require('../controllers/paymentController');
const checkoutController = require('../controllers/checkoutController');
const { authenticate } = require('../middleware/authMiddleware');
const { allowRoles } = require('../middleware/roleMiddleware');
const { uuidParam } = require('../validators/validateUuid');
const { config } = require('../config/env');

const sensitiveWriteLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: config.nodeEnv === 'test' ? 1000 : 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, message: 'Too many payment requests. Please try again shortly.' },
});

router.use(authenticate);

// Participant checkout and self-service history.
router.get('/config', controller.gatewayConfig);
router.post('/orders', sensitiveWriteLimit, allowRoles('PARTICIPANT'), controller.createOrder);
router.get('/orders', allowRoles('PARTICIPANT'), checkoutController.mine);
router.get('/orders/:orderId', allowRoles('PARTICIPANT'), uuidParam('orderId'), checkoutController.detail);
router.post('/verify', sensitiveWriteLimit, allowRoles('PARTICIPANT'), controller.verify);
router.post('/:orderId/failure', sensitiveWriteLimit, allowRoles('PARTICIPANT'), uuidParam('orderId'), controller.failure);
router.post('/:orderId/cancel', sensitiveWriteLimit, allowRoles('PARTICIPANT'), uuidParam('orderId'), controller.cancel);
router.get('/documents', allowRoles('PARTICIPANT'), controller.myDocuments);
router.get('/documents/:id/html', allowRoles('PARTICIPANT'), uuidParam('id'), controller.documentHtml);
router.get('/documents/:id/pdf', allowRoles('PARTICIPANT'), uuidParam('id'), controller.documentPdf);
router.get('/tickets', allowRoles('PARTICIPANT'), controller.myTickets);
router.get('/tickets/:id/qr', allowRoles('PARTICIPANT'), uuidParam('id'), controller.ticketQr);
router.get('/tickets/:id/pdf', allowRoles('PARTICIPANT'), uuidParam('id'), controller.ticketPdf);

// Organizer-scoped finance and ticket verification.
router.get('/organizer/analytics', allowRoles('ADMIN'), controller.organizerAnalytics);
router.get('/organizer/orders', allowRoles('ADMIN'), controller.organizerOrders);
router.get('/organizer/payments', allowRoles('ADMIN'), controller.organizerPayments);
router.post('/tickets/verify', sensitiveWriteLimit, allowRoles('ADMIN', 'SUPER_ADMIN'), controller.verifyTicket);

// Refunds: organizers request, super admins approve or reject when approval is required.
router.post('/refunds', sensitiveWriteLimit, allowRoles('PARTICIPANT', 'ADMIN', 'SUPER_ADMIN'), controller.requestRefund);
router.get('/refunds/pending', allowRoles('ADMIN', 'SUPER_ADMIN'), controller.pendingRefunds);
router.post('/refunds/:id/process', sensitiveWriteLimit, allowRoles('SUPER_ADMIN'), uuidParam('id'), controller.processRefund);
router.post('/refunds/:id/reject', sensitiveWriteLimit, allowRoles('SUPER_ADMIN'), uuidParam('id'), controller.rejectRefund);

// Platform-wide reporting.
router.get('/admin/analytics', allowRoles('SUPER_ADMIN'), controller.adminAnalytics);
router.get('/admin/payments/export', allowRoles('SUPER_ADMIN'), controller.adminPaymentsExport);
router.get('/admin/payments', allowRoles('SUPER_ADMIN'), controller.adminPayments);

module.exports = router;
