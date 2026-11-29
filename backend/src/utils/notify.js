'use strict';

const { redactSecrets } = require('./log');

async function notifySafely(promise) {
  try {
    return await promise;
  } catch (error) {
    console.error(`Notification delivery failed: ${redactSecrets(error)}`);
    return null;
  }
}

module.exports = { notifySafely };
