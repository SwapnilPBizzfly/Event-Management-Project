'use strict';

// All gateway amounts are integers in the currency's minor unit (paise for INR).
// Money is never accepted from the client; these helpers only convert values
// that were read back from the database or the provider.

function toMinorUnits(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) throw new Error('Invalid monetary amount');
  return Math.round(amount * 100);
}

function fromMinorUnits(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) throw new Error('Invalid minor-unit amount');
  return (amount / 100).toFixed(2);
}

function decimal(value) {
  return fromMinorUnits(toMinorUnits(value));
}

module.exports = { toMinorUnits, fromMinorUnits, decimal };
