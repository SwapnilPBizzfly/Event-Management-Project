'use strict';

const router = require('express').Router();
const controller = require('../controllers/ticketController');
const { authenticate } = require('../middleware/authMiddleware');
const { allowRoles } = require('../middleware/roleMiddleware');
const { uuidParam } = require('../validators/validateUuid');

router.get('/events/:eventId', uuidParam('eventId'), controller.listPublic);
router.get('/organizer/events/:eventId', authenticate, allowRoles('ORGANIZER'), uuidParam('eventId'), controller.listOwned);
router.post('/organizer/events/:eventId', authenticate, allowRoles('ORGANIZER'), uuidParam('eventId'), controller.create);
router.put('/organizer/events/:eventId/:ticketId', authenticate, allowRoles('ORGANIZER'), uuidParam('eventId'), uuidParam('ticketId'), controller.update);
router.delete('/organizer/events/:eventId/:ticketId', authenticate, allowRoles('ORGANIZER'), uuidParam('eventId'), uuidParam('ticketId'), controller.remove);

module.exports = router;
