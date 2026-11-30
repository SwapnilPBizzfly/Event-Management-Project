'use strict';

const crypto = require('node:crypto');
const QRCode = require('qrcode');
const PDFDocument = require('pdfkit');
const { config } = require('../config/env');

function randomCode(length = 8) {
  return crypto.randomBytes(Math.ceil(length / 2)).toString('hex').slice(0, length).toUpperCase();
}

function serial(prefix, extra = '') {
  const time = Date.now().toString(36).toUpperCase();
  return `${prefix}-${time}-${randomCode(6)}${extra ? `-${extra}` : ''}`;
}

function sign(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const mac = crypto.createHmac('sha256', config.jwtSecret).update(body).digest('base64url');
  return `${body}.${mac}`;
}

function verify(token) {
  if (typeof token !== 'string') return null;
  const [body, mac] = token.split('.');
  if (!body || !mac) return null;
  const expected = crypto.createHmac('sha256', config.jwtSecret).update(body).digest('base64url');
  const a = Buffer.from(expected);
  const b = Buffer.from(mac);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    return JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

function qrSvg(payload) {
  return QRCode.toString(payload, { type: 'svg', margin: 1, width: 240, color: { dark: '#17243A', light: '#FFFFFF' } });
}

function qrPng(payload) {
  return QRCode.toBuffer(payload, { type: 'png', margin: 1, width: 320, color: { dark: '#17243A', light: '#FFFFFF' } });
}

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });
}

async function renderTicketPdf(ticket) {
  const {
    eventTitle, eventDate, venue, location, attendeeName, registrationNumber,
    ticketNumber, ticketType, qrToken, instructions,
  } = ticket;
  const qr = await qrPng(qrToken);
  const doc = new PDFDocument({ size: 'A5', margin: 40 });
  const chunks = [];
  doc.on('data', (chunk) => chunks.push(chunk));
  const done = new Promise((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  doc.rect(0, 0, doc.page.width, 110).fill('#17243A');
  doc.fillColor('#FFFFFF').fontSize(22).font('Helvetica-Bold').text('EVENTORA', 40, 38);
  doc.fontSize(10).font('Helvetica').text('Digital Event Ticket', 40, 70);
  doc.fillColor('#17243A').moveDown(3);
  doc.fontSize(18).font('Helvetica-Bold').text(eventTitle || 'Event', { width: 300 });
  doc.moveDown(0.8).fontSize(10).font('Helvetica').fillColor('#475467');
  doc.text(`Date: ${formatDate(eventDate)}`);
  doc.text(`Venue: ${venue || location || '—'}`);
  doc.text(`Ticket type: ${ticketType || '—'}`);
  doc.moveDown(1).fillColor('#17243A').fontSize(12).font('Helvetica-Bold');
  doc.text(`Attendee: ${attendeeName || '—'}`);
  doc.fontSize(10).font('Helvetica').text(`Registration ID: ${registrationNumber || '—'}`);
  doc.text(`Ticket number: ${ticketNumber || '—'}`);
  doc.image(qr, 40, doc.y + 18, { width: 140 });
  doc.fontSize(9).fillColor('#475467').text('Scan at the venue entrance', 40, doc.y + 148, { width: 140, align: 'center' });
  if (instructions) {
    doc.fillColor('#17243A').fontSize(9).font('Helvetica-Bold').text('Instructions', 200, 300);
    doc.font('Helvetica').fillColor('#475467').text(String(instructions).slice(0, 500), 200, 316, { width: 240 });
  }
  doc.end();
  return done;
}

async function renderConfirmationPdf(data) {
  const {
    eventTitle, eventDate, venue, location, attendeeName, registrationNumber,
    ticketCategory, quantity, total, paymentMethod, paymentStatus, registeredAt,
  } = data;
  const doc = new PDFDocument({ size: 'A4', margin: 48 });
  const chunks = [];
  doc.on('data', (chunk) => chunks.push(chunk));
  const done = new Promise((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  doc.rect(0, 0, doc.page.width, 120).fill('#17243A');
  doc.fillColor('#FFFFFF').fontSize(24).font('Helvetica-Bold').text('EVENTORA', 48, 38);
  doc.fontSize(11).font('Helvetica').text('Registration confirmation', 48, 76);
  doc.fillColor('#17243A').moveDown(3);
  doc.fontSize(18).font('Helvetica-Bold').text(eventTitle || 'Event', { width: 460 });
  doc.moveDown(0.8).fontSize(10).font('Helvetica').fillColor('#475467');
  doc.text(`Date: ${formatDate(eventDate)}`);
  doc.text(`Venue: ${venue || location || '—'}`);
  doc.moveDown(1.2).fillColor('#17243A').fontSize(12).font('Helvetica-Bold').text('Registration details');
  doc.moveDown(0.5).fontSize(10).font('Helvetica').fillColor('#475467');
  doc.text(`Registration ID: ${registrationNumber || '—'}`);
  doc.text(`Attendee: ${attendeeName || '—'}`);
  doc.text(`Ticket category: ${ticketCategory || '—'}`);
  doc.text(`Quantity: ${quantity || 1}`);
  doc.text(`Total: ${total == null ? '—' : `INR ${Number(total).toFixed(2)}`}`);
  doc.text(`Payment method: ${paymentMethod || '—'}`);
  doc.text(`Payment status: ${paymentStatus || '—'}`);
  doc.text(`Registered on: ${formatDate(registeredAt)}`);
  doc.moveDown(1.4).fillColor('#17243A').fontSize(9).font('Helvetica-Bold');
  doc.text('Please carry this confirmation and a valid photo ID to the venue.');
  doc.end();
  return done;
}

module.exports = {
  randomCode,
  serial,
  sign,
  verify,
  qrSvg,
  qrPng,
  renderTicketPdf,
  renderConfirmationPdf,
  formatDate,
};
