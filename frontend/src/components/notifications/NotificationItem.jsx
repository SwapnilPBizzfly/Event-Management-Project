import React from 'react';
import { Bell, CalendarDays, CalendarClock, Check, CircleAlert, Clock3, CreditCard, Monitor, RotateCcw, UserCheck, UserMinus, UserPlus } from 'lucide-react';
import { isNotificationRead } from '../../utils/notificationTarget';
import { useTheme } from '../../context/ThemeContext';

const ICONS = {
  NEW_EVENT: CalendarDays,
  EVENT_UPDATED: CalendarDays,
  EVENT_CANCELLED: CircleAlert,
  ATTENDANCE_UPDATE: UserCheck,
  REGISTRATION: UserPlus,
  REGISTRATION_CANCELLED: UserMinus,
  EVENT_REMINDER: CalendarClock,
  SUBSCRIPTION: Bell,
  SUBSCRIPTION_CANCELLED: UserMinus,
  SYSTEM: Monitor,
  PAYMENT_SUCCESS: CreditCard,
  PAYMENT_FAILED: CircleAlert,
  PAYMENT_PENDING: Clock3,
  REFUND_INITIATED: RotateCcw,
  REFUND_COMPLETED: CreditCard,
  REFUND_REJECTED: CircleAlert,
};

export function notificationIcon(type) {
  return ICONS[type] || Bell;
}

export default function NotificationItem({ item, onOpen, onMarkRead }) {
  const { formatDateTime } = useTheme();
  const Icon = notificationIcon(item.type);
  const isRead = isNotificationRead(item);
  return <div className={`notification-dropdown-item ${isRead ? 'notification-read' : 'notification-unread'}`}>
    <button
      type="button"
      className="notification-item-main"
      aria-label={`Open ${item.title}`}
      onClick={(event) => { event.stopPropagation(); onOpen(item); }}
    >
      <span className="notification-item-icon"><Icon size={16}/></span>
      <span className="notification-item-copy"><strong>{item.title}</strong><span>{item.message}</span><small>{formatDateTime(item.createdAt)}</small></span>
    </button>
    {!isRead && <button
      type="button"
      className="notification-item-read"
      aria-label={`Mark ${item.title} as read`}
      title="Mark as read"
      onClick={(event) => { event.stopPropagation(); onMarkRead(item); }}
    ><Check size={14}/></button>}
  </div>;
}
