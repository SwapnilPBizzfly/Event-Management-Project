'use strict';

const PDFDocument = require('pdfkit');
const documentRepository = require('../repositories/documentRepository');
const { httpError } = require('../utils/httpError');
const { randomCode, formatDate } = require('../utils/ticketArtifacts');
const { escapeHtml } = require('./emailService');

function number(prefix, type) {
  const stamp = Date.now().toString(36).toUpperCase();
  return `${prefix}-${type === 'TAX_INVOICE' ? 'INV' : 'RCP'}-${stamp}-${randomCode(5)}`;
}

// Called only from the verified-payment transaction. A receipt is issued for
// every successful payment; a tax invoice is issued only when tax/GST details
// apply, so the two document types are never confused.
async function createForOrder(client, order, settings, payment, event) {
  const documents = [];
  const unitPrice = typeof order.subtotal?.div === 'function'
    ? order.subtotal.div(order.quantity)
    : Number(order.subtotal) / order.quantity;
  const lineItems = [{
    description: `${event.title} — ${order.ticketCategory?.name || 'Ticket'}`,
    quantity: order.quantity,
    unitPrice: String(unitPrice),
    amount: String(order.subtotal),
  }];
  const base = {
    orderId: order.id,
    currency: order.currency,
    subtotal: order.subtotal,
    tax: order.tax,
    total: order.total,
    billingName: order.participant?.name || 'Participant',
    billingEmail: order.participant?.email || '',
    lineItems,
    taxLabel: order.tax > 0 ? (event.taxLabel || settings?.taxLabel || 'Tax') : null,
    gstin: Number(order.tax) > 0 ? settings?.gstin || null : null,
    metadata: { transactionId: payment?.gatewayPaymentId || null, orderNumber: order.orderNumber },
  };
  const needsInvoice = Number(order.tax) > 0 || Boolean(settings?.gstin);
  const types = needsInvoice ? ['RECEIPT', 'TAX_INVOICE'] : ['RECEIPT'];
  for (const type of types) {
    const existing = await client.paymentDocument.findUnique({ where: { orderId_type: { orderId: order.id, type } } });
    if (existing) {
      documents.push(existing);
      continue;
    }
    for (let attempt = 0; attempt < 4; attempt += 1) {
      try {
        const prefix = type === 'TAX_INVOICE' ? settings?.invoicePrefix || 'INV' : settings?.receiptPrefix || 'RCP';
        documents.push(await client.paymentDocument.create({ data: { ...base, type, number: number(prefix, type) } }));
        break;
      } catch (error) {
        if (error?.code !== 'P2002' || attempt === 3) throw error;
      }
    }
  }
  return documents;
}

function toViewModel(document) {
  return {
    id: document.id,
    number: document.number,
    type: document.type,
    issuedAt: document.issuedAt,
    currency: document.currency,
    subtotal: Number(document.subtotal).toFixed(2),
    tax: Number(document.tax).toFixed(2),
    total: Number(document.total).toFixed(2),
    billingName: document.billingName,
    billingEmail: document.billingEmail,
    lineItems: document.lineItems,
    taxLabel: document.taxLabel,
    gstin: document.gstin,
    metadata: document.metadata,
    eventTitle: document.order?.event?.title,
    orderNumber: document.order?.orderNumber,
  };
}

function renderHtml(document) {
  const model = toViewModel(document);
  const rows = model.lineItems.map((item) => `<tr><td>${escapeHtml(item.description)}</td><td>${escapeHtml(item.quantity)}</td><td>${escapeHtml(item.unitPrice)}</td><td>${escapeHtml(item.amount)}</td></tr>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(model.type === 'TAX_INVOICE' ? 'Tax invoice' : 'Payment receipt')} ${escapeHtml(model.number)}</title>
  <style>body{font-family:Arial,sans-serif;color:#17243a;margin:32px;max-width:800px}h1{font-size:22px}table{width:100%;border-collapse:collapse;margin:24px 0}th,td{border:1px solid #dfe3ec;padding:8px;text-align:left}th{background:#f7f8fc}.muted{color:#667085;font-size:12px}</style></head><body>
  <h1>Eventora — ${model.type === 'TAX_INVOICE' ? 'Tax Invoice' : 'Payment Receipt'}</h1>
  <p class="muted">${escapeHtml(model.number)} · ${escapeHtml(formatDate(model.issuedAt))}</p>
  <p><strong>Billed to:</strong> ${escapeHtml(model.billingName)}<br>${escapeHtml(model.billingEmail)}</p>
  <p><strong>Event:</strong> ${escapeHtml(model.eventTitle || '')}<br><strong>Order:</strong> ${escapeHtml(model.orderNumber || '')}${model.gstin ? `<br><strong>GSTIN:</strong> ${escapeHtml(model.gstin)}` : ''}</p>
  <table><thead><tr><th>Description</th><th>Qty</th><th>Unit price</th><th>Amount</th></tr></thead><tbody>${rows}</tbody></table>
  <p>Subtotal: ${escapeHtml(model.currency)} ${escapeHtml(model.subtotal)}<br>${escapeHtml(model.taxLabel || 'Tax')}: ${escapeHtml(model.currency)} ${escapeHtml(model.tax)}<br><strong>Total paid: ${escapeHtml(model.currency)} ${escapeHtml(model.total)}</strong></p>
  <p class="muted">${model.type === 'TAX_INVOICE' ? 'This is a tax invoice.' : 'This is a payment receipt and is not a tax invoice.'}</p></body></html>`;
}

async function renderPdf(document) {
  const model = toViewModel(document);
  const doc = new PDFDocument({ margin: 48 });
  const chunks = [];
  doc.on('data', (chunk) => chunks.push(chunk));
  const done = new Promise((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
  doc.fontSize(20).font('Helvetica-Bold').text(`Eventora — ${model.type === 'TAX_INVOICE' ? 'Tax Invoice' : 'Payment Receipt'}`);
  doc.fontSize(10).font('Helvetica').fillColor('#475467').text(`${model.number} · ${formatDate(model.issuedAt)}`);
  doc.moveDown().fillColor('#17243A').text(`Billed to: ${model.billingName}`);
  doc.text(model.billingEmail);
  doc.text(`Event: ${model.eventTitle || ''}`);
  doc.text(`Order: ${model.orderNumber || ''}`);
  if (model.gstin) doc.text(`GSTIN: ${model.gstin}`);
  doc.moveDown();
  for (const item of model.lineItems) {
    doc.text(`${item.quantity} × ${item.description} — ${model.currency} ${item.amount}`);
  }
  doc.moveDown().text(`Subtotal: ${model.currency} ${model.subtotal}`);
  doc.text(`${model.taxLabel || 'Tax'}: ${model.currency} ${model.tax}`);
  doc.font('Helvetica-Bold').text(`Total paid: ${model.currency} ${model.total}`);
  doc.moveDown().font('Helvetica').fillColor('#475467').fontSize(9).text(
    model.type === 'TAX_INVOICE' ? 'This is a tax invoice.' : 'This is a payment receipt and is not a tax invoice.',
  );
  doc.end();
  return done;
}

async function findOwned(id, userId) {
  const document = await documentRepository.findOwned(id, userId);
  if (!document) throw httpError(404, 'Document not found');
  return document;
}

module.exports = { createForOrder, renderHtml, renderPdf, toViewModel, findOwned };
