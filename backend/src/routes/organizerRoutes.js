'use strict';

const router = require('express').Router();
const controller = require('../controllers/organizerController');
const eventFormController = require('../controllers/eventFormController');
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

module.exports = router;
