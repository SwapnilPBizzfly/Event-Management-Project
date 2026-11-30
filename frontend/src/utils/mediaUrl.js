import { apiOrigin } from '../services/api';

// Event payloads can contain either an absolute asset URL (current API) or a
// root-relative path from an older cached response. Resolve both safely; never
// let a relative /api or /uploads path hit the SPA origin.
export function mediaUrl(value) {
  const text = String(value ?? '').trim();
  if (!text) return '';
  if (/^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(text) || /^(?:data|blob):/i.test(text)) return text;
  const origin = apiOrigin || '';
  return `${origin}${text.startsWith('/') ? '' : '/'}${text}`;
}
