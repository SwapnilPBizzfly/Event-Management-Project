'use strict';

const { config } = require('../config/env');

function configuredOrigin() {
  const value = String(config.publicApiUrl || '').trim();
  if (!value) return '';
  try {
    // Accept a full URL as well as an origin; asset paths are appended by the
    // caller, so only the scheme/host/port part is used here.
    return new URL(value).origin;
  } catch {
    return value.replace(/\/+$/, '');
  }
}

// A browser-facing asset URL must be absolute: the SPA and API normally run on
// different origins in development. Deployment can set PUBLIC_API_URL; otherwise
// derive the origin from the request that produced the API response.
function requestOrigin(req) {
  const configured = configuredOrigin();
  if (configured) return configured;

  const host = req?.get?.('host');
  if (!host) return '';
  const forwardedProtocol = req.get('x-forwarded-proto');
  const protocol = String(forwardedProtocol || req.protocol || 'http').split(',')[0].trim();
  return `${protocol}://${host}`;
}

function assetUrl(req, pathname) {
  if (!pathname) return null;
  const value = String(pathname);
  if (/^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(value) || /^(?:data|blob):/i.test(value)) return value;

  const origin = requestOrigin(req);
  const normalized = value.startsWith('/') ? value : `/${value}`;
  return origin ? `${origin}${normalized}` : normalized;
}

module.exports = { assetUrl, requestOrigin };
