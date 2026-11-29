'use strict';

const nodemailer = require('nodemailer');
const emailRepository = require('../repositories/emailRepository');
const { config } = require('../config/env');
const { redactSecrets } = require('../utils/log');

let transporter;

function configured() {
  return Boolean(config.smtpHost && config.mailFrom);
}

function getTransporter() {
  if (!configured()) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: config.smtpHost,
      port: config.smtpPort,
      secure: config.smtpSecure,
      ...(config.smtpUser ? { auth: { user: config.smtpUser, pass: config.smtpPassword } } : {}),
    });
  }
  return transporter;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function layout(title, body) {
  return `<!doctype html><html><body style="margin:0;background:#f7f8fc;font-family:Arial,sans-serif;color:#17243a">
  <div style="max-width:620px;margin:0 auto;padding:28px">
    <div style="background:#17243a;color:#fff;padding:18px 24px;border-radius:10px 10px 0 0"><strong>Eventora</strong></div>
    <div style="background:#fff;padding:24px;border:1px solid #e6e8f0;border-top:0;border-radius:0 0 10px 10px">
      <h1 style="font-size:20px;margin:0 0 16px">${escapeHtml(title)}</h1>${body}
      <p style="font-size:12px;color:#667085;margin-top:24px">This is an automated message from Eventora. Please do not reply.</p>
    </div>
  </div></body></html>`;
}

const row = (label, value) => `<p style="margin:6px 0"><strong>${escapeHtml(label)}:</strong> ${escapeHtml(value)}</p>`;

function render(template, payload = {}) {
  const event = payload.event || {};
  const details = payload.details || {};
  const common = [
    row('Event', event.title),
    row('Date', event.eventDate),
    row('Venue', event.venueName || event.location),
    row('Registration ID', payload.registrationNumber),
  ].join('');

  switch (template) {
    case 'REGISTRATION_PENDING':
      return { subject: `Payment pending — ${event.title}`, html: layout('Complete your registration', `${common}${row('Order', payload.orderNumber)}${row('Amount', payload.amount)}<p style="margin-top:16px">Your seat is held temporarily. Complete the online payment to confirm your registration.</p>`) };
    case 'REGISTRATION_CONFIRMED':
      return { subject: `Registration confirmed — ${event.title}`, html: layout('You are registered', `${common}${row('Ticket', payload.ticketNumber)}${row('Name', `${details.firstName || ''} ${details.lastName || ''}`.trim())}<p style="margin-top:16px">Please carry this registration ID and a photo ID to the venue.</p>`) };
    case 'PAYMENT_SUCCESS':
      return { subject: `Payment received — ${event.title}`, html: layout('Payment successful', `${common}${row('Transaction ID', payload.transactionId)}${row('Amount paid', payload.amount)}${row('Payment method', payload.method)}${payload.receiptNumber ? row('Receipt', payload.receiptNumber) : ''}<p style="margin-top:16px">A verified payment receipt is available in your dashboard.</p>`) };
    case 'PAYMENT_FAILED':
      return { subject: `Payment unsuccessful — ${event.title}`, html: layout('Payment not completed', `${common}${row('Order', payload.orderNumber)}${row('Reason', payload.reason)}<p style="margin-top:16px">You can retry from your dashboard while the order is still open.</p>`) };
    case 'REGISTRATION_CANCELLED':
      return { subject: `Registration cancelled — ${event.title}`, html: layout('Registration cancelled', `${common}${row('Reason', payload.reason || 'Cancelled by participant')}`) };
    case 'REFUND_INITIATED':
      return { subject: `Refund initiated — ${event.title}`, html: layout('Refund initiated', `${common}${row('Refund ID', payload.refundId)}${row('Amount', payload.amount)}${row('Reason', payload.reason)}`) };
    case 'REFUND_COMPLETED':
      return { subject: `Refund completed — ${event.title}`, html: layout('Refund completed', `${common}${row('Refund ID', payload.refundId)}${row('Amount', payload.amount)}`) };
    case 'EVENT_REMINDER':
      return { subject: `Reminder — ${event.title} is coming up`, html: layout('Upcoming event', `${common}<p style="margin-top:16px">We look forward to seeing you.</p>`) };
    case 'ORGANIZER_NOTICE':
      return { subject: payload.subject || 'Eventora platform notice', html: layout('Platform update', `<p>${escapeHtml(payload.message || '')}</p>${common}`) };
    default:
      return { subject: payload.subject || 'Eventora notification', html: layout('Notification', `<p>${escapeHtml(payload.message || '')}</p>`) };
  }
}

async function queue(client, to, template, payload = {}) {
  if (!to) return null;
  const rendered = render(template, payload);
  return emailRepository.enqueue(client || require('../config/prisma').prisma, {
    to,
    subject: rendered.subject,
    template,
    payload: { ...payload, html: rendered.html },
  });
}

// Convenience wrapper used by registration/payment services. Delivery failures
// must never roll back a committed registration or payment.
async function queueSafely(client, to, template, payload) {
  try {
    return await queue(client, to, template, payload);
  } catch (error) {
    console.error(`Email queueing failed: ${redactSecrets(error)}`);
    return null;
  }
}

async function processOutbox(limit = 20) {
  const mailer = getTransporter();
  if (!mailer) return { configured: false, sent: 0, failed: 0 };
  const rows = await emailRepository.claimPending(limit);
  let sent = 0;
  let failed = 0;
  for (const row of rows) {
    try {
      await mailer.sendMail({
        from: config.mailFrom,
        to: row.to,
        subject: row.subject,
        html: row.payload?.html || layout(row.subject, `<p>${escapeHtml(row.template)}</p>`),
      });
      await emailRepository.markSent(row.id);
      sent += 1;
    } catch (error) {
      await emailRepository.markFailed(row.id, error?.message || error);
      failed += 1;
    }
  }
  return { configured: true, sent, failed };
}

module.exports = { configured, queue, queueSafely, processOutbox, render, escapeHtml };
