'use strict';

const checkoutService = require('../services/checkoutService');

async function mine(req, res, next) {
  try {
    res.json({ success: true, data: await checkoutService.mine(req.user.id, req.query) });
  } catch (error) { next(error); }
}

async function detail(req, res, next) {
  try {
    res.json({ success: true, data: { order: await checkoutService.detail(req.params.orderId, req.user.id) } });
  } catch (error) { next(error); }
}

module.exports = { mine, detail };
