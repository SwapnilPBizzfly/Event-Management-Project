'use strict';

const router = require('express').Router();
const controller = require('../controllers/organizerController');
const eventFormController = require('../controllers/eventFormController');
const eventController = require('../controllers/eventController');
const registrationController = require('../controllers/registrationController');
const ticketController = require('../controllers/ticketController');
const paymentController = require('../controllers/paymentController');
const { authenticate } = require('../middleware/authMiddleware');
const { allowRoles } = require('../middleware/roleMiddleware');
const { uuidParam } = require('../validators/validateUuid');

const organizer = [authenticate, allowRoles('ORGANIZER')];

router.get('/events', ...organizer, controller.listEvents);
router.get('/events/:id/image', ...organizer, uuidParam('id'), eventFormController.image);
router.get('/events/:id', ...organizer, uuidParam('id'), eventFormController.get);
router.post('/events', ...organizer, eventFormController.create);
router.put('/events/:id', ...organizer, uuidParam('id'), eventFormController.update);
router.delete('/events/:id', ...organizer, uuidParam('id'), eventFormController.remove);
router.get('/dashboard', ...organizer, controller.dashboard);

// Requested organizer resource paths. These are thin aliases over the same
// controllers/services used by the legacy routes, so validation, ownership and
// inventory rules have exactly one implementation.
router.get('/events/:eventId/tickets', ...organizer, uuidParam('eventId'), ticketController.listOwned);
router.post('/events/:eventId/tickets', ...organizer, uuidParam('eventId'), ticketController.create);
router.put('/tickets/:id', ...organizer, uuidParam('id'), ticketController.updateById);
router.delete('/tickets/:id', ...organizer, uuidParam('id'), ticketController.removeById);
router.patch('/tickets/:id/status', ...organizer, uuidParam('id'), ticketController.setStatus);
router.get('/events/:eventId/participants', ...organizer, uuidParam('eventId'), eventController.attendees);
router.get('/participants', ...organizer, registrationController.organizerParticipants);
router.get('/participants/export', ...organizer, registrationController.exportOrganizerParticipants);
router.post('/participants/:registrationId/payments/collect', ...organizer, uuidParam('registrationId'), registrationController.collectVenuePayment);
router.get('/payments', ...organizer, paymentController.organizerPayments);

module.exports = router;
