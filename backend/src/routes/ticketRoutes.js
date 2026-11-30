'use strict';

const router = require('express').Router();
const controller = require('../controllers/ticketController');
const { authenticate, optionalAuthenticate } = require('../middleware/authMiddleware');
const { allowRoles } = require('../middleware/roleMiddleware');
const { uuidParam } = require('../validators/validateUuid');

// Public catalog and organizer management paths used by the existing client.
router.get('/events/:eventId', uuidParam('eventId'), controller.listPublic);
router.get('/event/:eventId', uuidParam('eventId'), controller.listPublic);
router.get('/organizer/events/:eventId', authenticate, allowRoles('ORGANIZER'), uuidParam('eventId'), controller.listOwned);
router.post('/organizer/events/:eventId', authenticate, allowRoles('ORGANIZER'), uuidParam('eventId'), controller.create);
router.put('/organizer/events/:eventId/:ticketId', authenticate, allowRoles('ORGANIZER'), uuidParam('eventId'), uuidParam('ticketId'), controller.update);
router.delete('/organizer/events/:eventId/:ticketId', authenticate, allowRoles('ORGANIZER'), uuidParam('eventId'), uuidParam('ticketId'), controller.remove);

// Standalone ticket-management resource paths. They share the same controllers
// and service, so there is only one implementation of every rule.
router.post('/', authenticate, allowRoles('ORGANIZER'), controller.createFromBody);
router.get('/:id', optionalAuthenticate, uuidParam('id'), controller.detail);
router.put('/:id', authenticate, allowRoles('ORGANIZER'), uuidParam('id'), controller.updateById);
router.delete('/:id', authenticate, allowRoles('ORGANIZER'), uuidParam('id'), controller.removeById);
router.patch('/:id/status', authenticate, allowRoles('ORGANIZER'), uuidParam('id'), controller.setStatus);

module.exports = router;
