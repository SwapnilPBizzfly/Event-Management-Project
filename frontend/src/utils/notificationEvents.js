export const NOTIFICATIONS_CHANGED = 'eventora:notifications-changed';

function canUseWindow() {
  return typeof window !== 'undefined' && typeof window.addEventListener === 'function';
}

/** Tell every mounted notification view that inbox data has changed. */
export function notifyNotificationsChanged(source) {
  if (!canUseWindow() || typeof window.CustomEvent !== 'function') return;
  window.dispatchEvent(new window.CustomEvent(NOTIFICATIONS_CHANGED, { detail: { source } }));
}

/** Subscribe to inbox changes. The source id lets the caller ignore its own updates. */
export function subscribeToNotifications(handler) {
  if (!canUseWindow()) return () => {};
  const listener = (event) => handler(event?.detail?.source);
  window.addEventListener(NOTIFICATIONS_CHANGED, listener);
  return () => window.removeEventListener(NOTIFICATIONS_CHANGED, listener);
}
