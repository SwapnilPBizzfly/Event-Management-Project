'use strict';

const router = require('express').Router();
const controller = require('../controllers/eventController');
const eventFormController = require('../controllers/eventFormController');
const { authenticate, optionalAuthenticate } = require('../middleware/authMiddleware');
const { allowRoles } = require('../middleware/roleMiddleware');
const { uuidParam } = require('../validators/validateUuid');

router.get('/', controller.list);
router.get('/:id/image', uuidParam('id'), eventFormController.publicImage);
router.get('/:id/availability', optionalAuthenticate, uuidParam('id'), controller.availability);
router.get('/:id', optionalAuthenticate, uuidParam('id'), controller.get);
router.post('/', authenticate, allowRoles('ORGANIZER'), controller.create);
router.put('/:id', authenticate, allowRoles('ORGANIZER'), uuidParam('id'), controller.update);
router.patch('/:id/cancel', authenticate, allowRoles('ORGANIZER'), uuidParam('id'), controller.remove);
router.delete('/:id', authenticate, allowRoles('ORGANIZER'), uuidParam('id'), controller.remove);
router.get('/:eventId/registrations', authenticate, allowRoles('ORGANIZER'), uuidParam('eventId'), controller.attendees);

module.exports = router;
