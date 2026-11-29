'use strict';

function redactSecrets(value) {
  let message = String(value?.stack || value?.message || value || '');
  message = message.replace(/(postgres(?:ql)?):\/\/[^@\s]+@/gi, '$1://<redacted>@');
  message = message.replace(/\b(password|pwd|secret|token)=([^\s&;"']+)/gi, '$1=<redacted>');
  return message;
}

module.exports = { redactSecrets };
