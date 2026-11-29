'use strict';

const checkoutService = require('../services/checkoutService');
const { paymentListQuerySchema } = require('../validators');

async function mine(req, res, next) {
  try {
    const query = paymentListQuerySchema.parse(req.query);
    res.json({
      success: true,
      message: 'Payments retrieved successfully',
      data: await checkoutService.mine(req.user.id, query),
    });
  } catch (error) { next(error); }
}

async function detail(req, res, next) {
  try {
    res.json({ success: true, data: { order: await checkoutService.detail(req.params.orderId, req.user.id) } });
  } catch (error) { next(error); }
}

module.exports = { mine, detail };
