'use strict';

const router = require('express').Router();
const controller = require('../controllers/registrationController');
const { authenticate } = require('../middleware/authMiddleware');
const { allowRoles } = require('../middleware/roleMiddleware');
const { uuidParam } = require('../validators/validateUuid');

router.use(authenticate);
router.get('/my', allowRoles('PARTICIPANT'), controller.mine);
router.get('/:registrationId/confirmation/pdf', allowRoles('PARTICIPANT'), uuidParam('registrationId'), controller.confirmationPdf);
router.get('/:registrationId', allowRoles('PARTICIPANT'), uuidParam('registrationId'), controller.detail);
router.post('/:eventId', allowRoles('PARTICIPANT'), uuidParam('eventId'), controller.create);
router.delete('/:registrationId', allowRoles('PARTICIPANT'), uuidParam('registrationId'), controller.cancel);

module.exports = router;
