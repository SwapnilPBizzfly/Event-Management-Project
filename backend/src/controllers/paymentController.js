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
const refundRepository = require('../repositories/refundRepository');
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
    res.json({ success: true, data: { order: await checkoutService.detail(req.params.orderId, req.user) } });
  } catch (error) { next(error); }
}

async function organizerDetail(req, res, next) {
  try {
    res.json({ success: true, data: { order: await checkoutService.detail(req.params.orderId, req.user) } });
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
    res.json({ success: true, data: await ticketService.verifyForOrganizer(token, req.user.id) });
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

async function organizerRefunds(req, res, next) {
  return handle(async () => {
    const query = paymentListQuerySchema.parse(req.query);
    const [refunds, total] = await refundRepository.listForOrganizer(req.user.id, query);
    return {
      refunds: refunds.map((refund) => ({
        id: refund.id,
        orderId: refund.orderId,
        orderNumber: refund.order?.orderNumber,
        eventTitle: refund.order?.event?.title,
        participantName: refund.requestedBy?.name || refund.order?.participant?.name,
        participantEmail: refund.requestedBy?.email || refund.order?.participant?.email,
        amount: Number(refund.amount).toFixed(2),
        status: refund.status,
        reason: refund.reason,
        gatewayRefundId: refund.gatewayRefundId,
        createdAt: refund.createdAt,
        processedAt: refund.processedAt,
      })),
      pagination: { page: query.page, limit: query.limit, total },
    };
  }, res, next);
}

function csvValue(value) {
  const text = String(value ?? '');
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

async function organizerOrders(req, res, next) {
  try {
    const query = paymentListQuerySchema.parse(req.query);
    const [orders, total] = await orderRepository.listForOrganizer(req.user.id, query);
    res.json({
      success: true,
      data: {
        orders: orders.map((order) => {
          const payment = Array.isArray(order.payments) ? order.payments[0] : null;
          return {
            ...checkoutService.checkoutView(order).order,
            participantName: order.participant?.name || '',
            participantEmail: order.participant?.email || '',
            paymentMethod: payment?.method || (Number(order.total) === 0 ? 'FREE' : ''),
            transactionId: payment?.gatewayPaymentId || '',
            paymentStatus: payment?.status || '',
            createdAt: order.createdAt,
            paidAt: order.paidAt,
            expiresAt: order.expiresAt,
          };
        }),
        pagination: { page: query.page, limit: query.limit, total },
      },
    });
  } catch (error) { next(error); }
}

async function organizerExport(req, res, next) {
  try {
    const query = paymentListQuerySchema.parse(req.query);
    const payments = await paymentRepository.exportForOrganizer(req.user.id, query);
    const header = ['Order', 'Event', 'Participant', 'Email', 'Ticket', 'Qty', 'Amount', 'Currency', 'Payment Status', 'Order Status', 'Method', 'Transaction', 'Date'];
    const rows = payments.map((payment) => [
      payment.order?.orderNumber,
      payment.order?.event?.title,
      payment.order?.participant?.name,
      payment.order?.participant?.email,
      payment.order?.ticketCategory?.name,
      payment.order?.quantity,
      Number(payment.amount).toFixed(2),
      payment.currency,
      payment.status,
      payment.order?.status,
      payment.method,
      payment.gatewayPaymentId,
      payment.createdAt?.toISOString?.() || payment.createdAt,
    ]);
    const csv = [header, ...rows].map((row) => row.map(csvValue).join(',')).join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="eventora-payments-export.csv"');
    res.send(csv);
  } catch (error) { next(error); }
}

async function organizerPayments(req, res, next) {
  try {
    const query = paymentListQuerySchema.parse(req.query);
    const [payments, total] = await paymentRepository.listForOrganizer(req.user.id, query);
    res.json({
      success: true,
      data: {
        payments: payments.map((payment) => ({
          id: payment.id,
          transactionId: payment.gatewayPaymentId,
          orderId: payment.orderId,
          orderNumber: payment.order?.orderNumber,
          eventId: payment.order?.event?.id,
          eventTitle: payment.order?.event?.title,
          participantName: payment.order?.participant?.name,
          participantEmail: payment.order?.participant?.email,
          ticketType: payment.order?.ticketCategory?.name,
          amount: Number(payment.amount).toFixed(2),
          currency: payment.currency,
          method: payment.method,
          status: payment.status,
          createdAt: payment.createdAt,
          paidAt: payment.paidAt,
          errorCode: payment.errorCode,
          errorMessage: payment.errorMessage,
        })),
        pagination: { page: query.page, limit: query.limit, total },
      },
    });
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
  organizerDetail,
  organizerOrders,
  organizerPayments,
  organizerRefunds,
  organizerExport,
  webhook,
};
