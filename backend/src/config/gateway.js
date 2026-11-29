'use strict';

// The ONLY place that talks to the payment provider. Secret keys never leave
// this module and are never returned to controllers or the browser.

const crypto = require('node:crypto');
const Razorpay = require('razorpay');
const { config } = require('./env');
const { httpError } = require('../utils/httpError');

let client;

function getClient() {
  if (!config.razorpayKeyId || !config.razorpayKeySecret) {
    throw httpError(503, 'Online payments are not configured for this deployment.');
  }
  if (!client) {
    client = new Razorpay({
      key_id: config.razorpayKeyId,
      key_secret: config.razorpayKeySecret,
    });
  }
  return client;
}

function isConfigured() {
  return Boolean(config.razorpayKeyId && config.razorpayKeySecret);
}

function publicConfig() {
  return { provider: 'razorpay', keyId: config.razorpayKeyId, configured: isConfigured() };
}

function safeEqual(expected, received) {
  if (typeof received !== 'string' || !/^[a-f0-9]+$/i.test(received)) return false;
  const a = Buffer.from(String(expected), 'utf8');
  const b = Buffer.from(received, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Razorpay checkout signature: HMAC_SHA256(key_secret, order_id + '|' + payment_id)
function verifyPaymentSignature({ orderId, paymentId, signature }) {
  if (!config.razorpayKeySecret || !orderId || !paymentId || !signature) return false;
  const expected = crypto
    .createHmac('sha256', config.razorpayKeySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  return safeEqual(expected, signature);
}

// Razorpay webhook signature: HMAC_SHA256(webhook_secret, raw_request_body)
function verifyWebhookSignature(rawBody, signature) {
  if (!config.razorpayWebhookSecret || !rawBody || !signature) return false;
  const expected = crypto
    .createHmac('sha256', config.razorpayWebhookSecret)
    .update(rawBody)
    .digest('hex');
  return safeEqual(expected, signature);
}

async function createOrder({ amount, currency, receipt, notes }) {
  try {
    return await getClient().orders.create({ amount, currency, receipt, notes });
  } catch (error) {
    // Never echo provider responses: they may contain request/account metadata.
    console.error(`Razorpay order creation failed: ${error?.statusCode || 'unknown'}`);
    throw httpError(502, 'Payment order could not be created. Please try again.');
  }
}

async function fetchPayment(paymentId) {
  try {
    return await getClient().payments.fetch(paymentId);
  } catch (error) {
    console.error(`Razorpay payment fetch failed: ${error?.statusCode || 'unknown'}`);
    throw httpError(502, 'Payment status could not be verified. Please try again.');
  }
}

// Used by `order.paid` webhooks where the payload identifies an order rather
// than a single payment. The provider response is still authoritative.
async function fetchOrderPayments(orderId) {
  try {
    const result = await getClient().orders.fetchPayments(orderId);
    return result?.items || [];
  } catch (error) {
    console.error(`Razorpay order payments fetch failed: ${error?.statusCode || 'unknown'}`);
    throw httpError(502, 'Payment status could not be verified.');
  }
}

async function createRefund({ paymentId, amount, notes }) {
  try {
    return await getClient().refunds.create({
      payment_id: paymentId,
      amount, // paise; full or partial refund of the captured payment
      notes: notes || {},
    });
  } catch (error) {
    console.error(`Razorpay refund failed: ${error?.statusCode || 'unknown'}`);
    throw httpError(502, 'Refund could not be processed with the payment provider.');
  }
}

async function fetchRefund(refundId) {
  try {
    return await getClient().refunds.fetch(refundId);
  } catch (error) {
    console.error(`Razorpay refund fetch failed: ${error?.statusCode || 'unknown'}`);
    throw httpError(502, 'Refund status could not be verified.');
  }
}

module.exports = {
  isConfigured,
  publicConfig,
  createOrder,
  fetchPayment,
  fetchOrderPayments,
  createRefund,
  fetchRefund,
  verifyPaymentSignature,
  verifyWebhookSignature,
};
