'use strict';

const router = require('express').Router();
const controller = require('../controllers/eventController');
const { authenticate, optionalAuthenticate } = require('../middleware/authMiddleware');
const { allowRoles } = require('../middleware/roleMiddleware');
const { uuidParam } = require('../validators/validateUuid');

router.get('/', controller.list);
router.get('/:id', optionalAuthenticate, uuidParam('id'), controller.get);
router.post('/', authenticate, allowRoles('ADMIN'), controller.create);
router.put('/:id', authenticate, allowRoles('ADMIN'), uuidParam('id'), controller.update);
router.patch('/:id/cancel', authenticate, allowRoles('ADMIN'), uuidParam('id'), controller.remove);
router.delete('/:id', authenticate, allowRoles('ADMIN'), uuidParam('id'), controller.remove);
router.get('/:eventId/registrations', authenticate, allowRoles('ADMIN'), uuidParam('eventId'), controller.attendees);

module.exports = router;
