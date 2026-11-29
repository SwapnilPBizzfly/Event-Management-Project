'use strict';

const router = require('express').Router();
const controller = require('../controllers/authController');
const { authenticate } = require('../middleware/authMiddleware');

router.post('/register', controller.register);
router.post('/register-organizer', controller.registerOrganizer);
router.post('/login', controller.login);
router.post('/two-factor/verify', controller.verifyTwoFactorLogin);
router.get('/me', authenticate, controller.me);

module.exports = router;
