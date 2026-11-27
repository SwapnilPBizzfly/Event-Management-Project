const router = require('express').Router(); const c = require('../controllers/registrationController'); const { authenticate } = require('../middleware/authMiddleware'); const { allowRoles } = require('../middleware/roleMiddleware'); const { uuidParam } = require('../middleware/validateUuid');
router.use(authenticate); router.get('/my', allowRoles('PARTICIPANT'), c.mine); router.post('/:eventId', allowRoles('PARTICIPANT'), uuidParam('eventId'), c.create); router.delete('/:registrationId', allowRoles('PARTICIPANT'), uuidParam('registrationId'), c.cancel);
module.exports = router;
