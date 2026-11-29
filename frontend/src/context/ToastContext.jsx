import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ToastNotification } from '../components/common/ui';

const ToastContext = createContext(null);
const DURATION = { success: 3800, info: 3800, warning: 5000, error: 6000 };
const MAX_VISIBLE = 4;

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const timers = useRef(new Set());

  useEffect(() => () => {
    timers.current.forEach((timer) => clearTimeout(timer));
    timers.current.clear();
  }, []);

  function notify(message, type = 'success') {
    const text = String(message ?? '').trim();
    if (!text) return;
    const tone = DURATION[type] ? type : 'info';
    const id = `${Date.now()}-${Math.random()}`;
    setItems((current) => {
      // Repeated identical feedback is never announced twice in a row.
      if (current.some((item) => item.message === text && item.type === tone)) return current;
      return [...current, { id, message: text, type: tone }].slice(-MAX_VISIBLE);
    });
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      setItems((current) => current.filter((item) => item.id !== id));
    }, DURATION[tone]);
    timers.current.add(timer);
  }

  function dismiss(id) {
    setItems((current) => current.filter((item) => item.id !== id));
  }

  const value = useMemo(() => notify, []);
  return <ToastContext.Provider value={value}>{children}
    <div className="toast-stack" aria-live="polite" aria-atomic="false">
      {items.map((item) => <ToastNotification key={item.id} item={item} onDismiss={dismiss}/>)}
    </div>
  </ToastContext.Provider>;
}

export function useToast() {
  const notify = useContext(ToastContext);
  if (!notify) throw new Error('useToast must be used inside ToastProvider');
  return notify;
}
