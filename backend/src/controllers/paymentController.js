'use strict';

const {
  checkoutInputSchema,
  verifyPaymentSchema,
  paymentFailureSchema,
  refundRequestSchema,
  paymentListQuerySchema,
} = require('../validators');
const checkoutService = require('../services/checkoutService');
const paymentService = require('../services/paymentService');
const ticketService = require('../services/ticketGenerationService');
const ticketArtifacts = require('../utils/ticketArtifacts');
const documentService = require('../services/documentService');
const orderRepository = require('../repositories/orderRepository');
const paymentRepository = require('../repositories/paymentRepository');
const documentRepository = require('../repositories/documentRepository');
const gateway = require('../config/gateway');
const { httpError } = require('../utils/httpError');

async function gatewayConfig(_req, res) {
  res.json({ success: true, data: gateway.publicConfig() });
}

async function handle(fn, res, next) {
  try { res.json({ success: true, data: await fn() }); } catch (error) { next(error); }
}

async function createOrder(req, res, next) {
  try {
    const input = checkoutInputSchema.parse(req.body);
    const data = await checkoutService.create(req.user, input, req.body);
    res.status(201).json({ success: true, data, message: 'Order created.' });
  } catch (error) { next(error); }
}

async function verify(req, res, next) {
  try {
    const input = verifyPaymentSchema.parse(req.body);
    const data = await paymentService.verify(req.user.id, input);
    res.json({ success: true, data, message: 'Payment verified and registration confirmed.' });
  } catch (error) { next(error); }
}

async function failure(req, res, next) {
  try {
    const input = paymentFailureSchema.parse(req.body);
    const data = await paymentService.recordFailure(req.params.orderId, {
      reason: input.reason,
      paymentId: input.razorpayPaymentId,
      errorCode: input.errorCode,
      userId: req.user.id,
    });
    res.json({ success: true, data, message: 'Payment failure recorded.' });
  } catch (error) { next(error); }
}

async function cancel(req, res, next) {
  try {
    const data = await paymentService.cancelOrder(req.params.orderId, req.user);
    res.json({ success: true, data, message: 'Payment order cancelled.' });
  } catch (error) { next(error); }
}

async function mine(req, res, next) {
  return handle(() => checkoutService.mine(req.user.id, req.query), res, next);
}

async function detail(req, res, next) {
  try {
    res.json({ success: true, data: { order: await checkoutService.detail(req.params.orderId, req.user.id) } });
  } catch (error) { next(error); }
}

async function myDocuments(req, res, next) {
  try {
    const documents = await documentRepository.listMine(req.user.id);
    res.json({ success: true, data: { documents: documents.map((document) => documentService.toViewModel(document)) } });
  } catch (error) { next(error); }
}

async function documentHtml(req, res, next) {
  try {
    const document = await documentService.findOwned(req.params.id, req.user.id);
    res.type('html').send(documentService.renderHtml(document));
  } catch (error) { next(error); }
}

async function documentPdf(req, res, next) {
  try {
    const document = await documentService.findOwned(req.params.id, req.user.id);
    const pdf = await documentService.renderPdf(document);
    res.type('application/pdf').set('Content-Disposition', `attachment; filename="${document.number}.pdf"`).send(pdf);
  } catch (error) { next(error); }
}

async function myTickets(req, res, next) {
  return handle(() => ticketService.mine(req.user.id).then((tickets) => ({ tickets })), res, next);
}

async function ticketQr(req, res, next) {
  try {
    const tickets = await ticketService.mine(req.user.id);
    const ticket = tickets.find((item) => item.id === req.params.id);
    if (!ticket) throw httpError(404, 'Ticket not found');
    res.type('image/svg+xml').send(await ticketArtifacts.qrSvg(ticket.qrToken));
  } catch (error) { next(error); }
}

async function ticketPdf(req, res, next) {
  try {
    const tickets = await ticketService.mine(req.user.id);
    const ticket = tickets.find((item) => item.id === req.params.id);
    if (!ticket) throw httpError(404, 'Ticket not found');
    const pdf = await ticketArtifacts.renderTicketPdf({
      eventTitle: ticket.event?.title,
      eventDate: ticket.event?.eventDate,
      venue: ticket.event?.venueName,
      location: ticket.event?.location,
      attendeeName: ticket.attendeeName,
      registrationNumber: ticket.registrationNumber,
      ticketNumber: ticket.ticketNumber,
      ticketType: ticket.ticketType,
      qrToken: ticket.qrToken,
      instructions: ticket.event?.description,
    });
    res.type('application/pdf').set('Content-Disposition', `attachment; filename="${ticket.ticketNumber}.pdf"`).send(pdf);
  } catch (error) { next(error); }
}

async function verifyTicket(req, res, next) {
  try {
    const token = String(req.body.token || '').trim();
    if (!token) throw httpError(400, 'Scan or enter a QR token.');
    res.json({ success: true, data: await ticketService.verifyForOrganizer(token, req.user.id, { isSuperAdmin: req.user.role === 'SUPER_ADMIN' }) });
  } catch (error) { next(error); }
}

async function requestRefund(req, res, next) {
  try {
    const input = refundRequestSchema.parse(req.body);
    const data = await paymentService.requestRefund(req.user, input);
    res.status(201).json({ success: true, data, message: data.pendingApproval ? 'Refund requested and awaiting approval.' : 'Refund processed.' });
  } catch (error) { next(error); }
}

async function pendingRefunds(req, res, next) {
  return handle(() => paymentService.listPendingRefunds(req.user).then((refunds) => ({ refunds })), res, next);
}

async function processRefund(req, res, next) {
  try {
    const data = await paymentService.processRefund(req.params.id, req.user);
    res.json({ success: true, data: { refund: data }, message: 'Refund processed.' });
  } catch (error) { next(error); }
}

async function rejectRefund(req, res, next) {
  try {
    const data = await paymentService.rejectRefund(req.params.id, req.user);
    res.json({ success: true, data: { refund: data }, message: 'Refund request rejected.' });
  } catch (error) { next(error); }
}

async function organizerAnalytics(req, res, next) {
  return handle(() => paymentService.analytics({ organizerId: req.user.id }), res, next);
}

async function organizerOrders(req, res, next) {
  try {
    const query = paymentListQuerySchema.parse(req.query);
    const [orders, total] = await orderRepository.listForOrganizer(req.user.id, query);
    res.json({
      success: true,
      data: { orders: orders.map((order) => checkoutService.checkoutView(order).order), pagination: { page: query.page, limit: query.limit, total } },
    });
  } catch (error) { next(error); }
}

async function organizerPayments(req, res, next) {
  try {
    const query = paymentListQuerySchema.parse(req.query);
    const payments = await paymentRepository.listForOrganizer(req.user.id, query);
    res.json({ success: true, data: { payments } });
  } catch (error) { next(error); }
}

async function adminAnalytics(req, res, next) {
  return handle(() => paymentService.analytics({}), res, next);
}

async function adminPayments(req, res, next) {
  try {
    const query = paymentListQuerySchema.parse(req.query);
    const payments = await paymentRepository.listAll(query);
    res.json({ success: true, data: { payments } });
  } catch (error) { next(error); }
}

function csvCell(value) {
  const text = value == null ? '' : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

async function adminPaymentsExport(req, res, next) {
  try {
    const query = paymentListQuerySchema.parse(req.query);
    const payments = await paymentRepository.exportAll(query);
    const rows = [['Date', 'Transaction ID', 'Order', 'Event', 'Participant', 'Email', 'Amount', 'Currency', 'Method', 'Status']];
    for (const payment of payments) {
      rows.push([
        payment.createdAt?.toISOString?.() || payment.createdAt,
        payment.gatewayPaymentId,
        payment.order?.orderNumber,
        payment.order?.event?.title,
        payment.order?.participant?.name,
        payment.order?.participant?.email,
        Number(payment.amount).toFixed(2),
        payment.currency,
        payment.method,
        payment.status,
      ]);
    }
    const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`;
    res.type('text/csv').set('Content-Disposition', 'attachment; filename="eventora-payments.csv"').send(csv);
  } catch (error) { next(error); }
}

async function webhook(req, res, next) {
  try {
    const data = await paymentService.processWebhook(req.body, req.headers['x-razorpay-signature']);
    res.json({ success: true, data, message: 'Webhook received.' });
  } catch (error) { next(error); }
}

module.exports = {
  gatewayConfig,
  createOrder,
  verify,
  failure,
  cancel,
  mine,
  detail,
  myDocuments,
  documentHtml,
  documentPdf,
  myTickets,
  ticketQr,
  ticketPdf,
  verifyTicket,
  requestRefund,
  pendingRefunds,
  processRefund,
  rejectRefund,
  organizerAnalytics,
  organizerOrders,
  organizerPayments,
  adminAnalytics,
  adminPayments,
  adminPaymentsExport,
  webhook,
};
