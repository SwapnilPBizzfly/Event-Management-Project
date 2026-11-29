'use strict';

const router = require('express').Router();
const controller = require('../controllers/organizerController');
const { authenticate } = require('../middleware/authMiddleware');
const { allowRoles } = require('../middleware/roleMiddleware');

router.get('/events', authenticate, allowRoles('ORGANIZER'), controller.listEvents);
router.get('/dashboard', authenticate, allowRoles('ORGANIZER'), controller.dashboard);

module.exports = router;
