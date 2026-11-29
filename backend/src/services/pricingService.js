'use strict';

const { httpError } = require('../utils/httpError');
const { toMinorUnits, fromMinorUnits } = require('../utils/money');

// Pure, deterministic pricing. Inputs come from the database only.
// Rules: a qualifying group price takes precedence over early-bird pricing;
// taxes are computed on the charged subtotal after any discount.
function computePrice(ticket, quantity, taxRate = 0, now = new Date()) {
  const qty = Number(quantity);
  if (!Number.isInteger(qty) || qty < 1) throw httpError(400, 'Quantity must be a positive integer.');
  if (ticket.maxPerOrder && qty > ticket.maxPerOrder) {
    throw httpError(400, `A maximum of ${ticket.maxPerOrder} tickets can be bought per order.`);
  }

  const base = toMinorUnits(ticket.price ?? 0);
  const earlyBirdActive = ticket.earlyBirdPrice != null
    && (!ticket.earlyBirdEndsAt || new Date(ticket.earlyBirdEndsAt).getTime() > now.getTime());
  const groupActive = ticket.groupPrice != null
    && ticket.groupMinQuantity != null
    && qty >= Number(ticket.groupMinQuantity);

  const chargedUnit = groupActive
    ? toMinorUnits(ticket.groupPrice)
    : earlyBirdActive ? toMinorUnits(ticket.earlyBirdPrice) : base;
  const subtotal = chargedUnit * qty;
  const discount = Math.max(0, base * qty - subtotal);
  const rate = Math.max(0, Number(taxRate) || 0);
  const tax = Math.round((subtotal * rate) / 100);
  const total = subtotal + tax;

  return {
    unitPrice: fromMinorUnits(chargedUnit),
    subtotal: fromMinorUnits(subtotal),
    discount: fromMinorUnits(discount),
    tax: fromMinorUnits(tax),
    total: fromMinorUnits(total),
    currency: 'INR',
    pricing: {
      basePrice: fromMinorUnits(base),
      earlyBirdApplied: !groupActive && earlyBirdActive,
      groupApplied: groupActive,
      taxRate: rate,
    },
  };
}

module.exports = { computePrice };
