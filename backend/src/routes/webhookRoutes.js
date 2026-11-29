'use strict';

// Mounted BEFORE express.json(): Razorpay signatures are computed over the
// exact raw bytes of the request body, so it must not be re-serialized.

const router = require('express').Router();
const controller = require('../controllers/paymentController');

router.post('/', controller.webhook);

module.exports = router;
