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
// Requested alias; shares the same guarded controller as /orders.
router.post('/create-order', sensitiveWriteLimit, allowRoles('PARTICIPANT'), controller.createOrder);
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
router.get('/organizer/analytics', allowRoles('ORGANIZER'), controller.organizerAnalytics);
router.get('/organizer/orders', allowRoles('ORGANIZER'), controller.organizerOrders);
router.get('/organizer/orders/:orderId', allowRoles('ORGANIZER'), uuidParam('orderId'), controller.organizerDetail);
router.get('/organizer/payments', allowRoles('ORGANIZER'), controller.organizerPayments);
router.get('/organizer/refunds', allowRoles('ORGANIZER'), controller.organizerRefunds);
router.get('/organizer/export', allowRoles('ORGANIZER'), controller.organizerExport);
router.post('/tickets/verify', sensitiveWriteLimit, allowRoles('ORGANIZER'), controller.verifyTicket);

// Refunds: participants and organizers request; organizers approve, process or
// reject requests that belong to their own events.
router.post('/refunds', sensitiveWriteLimit, allowRoles('PARTICIPANT', 'ORGANIZER'), controller.requestRefund);
router.get('/refunds/pending', allowRoles('ORGANIZER'), controller.pendingRefunds);
router.post('/refunds/:id/process', sensitiveWriteLimit, allowRoles('ORGANIZER'), uuidParam('id'), controller.processRefund);
router.post('/refunds/:id/reject', sensitiveWriteLimit, allowRoles('ORGANIZER'), uuidParam('id'), controller.rejectRefund);

module.exports = router;
