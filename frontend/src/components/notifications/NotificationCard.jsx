import React from 'react';
import { CalendarDays, Check, ExternalLink, RotateCcw, Trash2 } from 'lucide-react';
import { notificationIcon } from './NotificationItem';
import { isNotificationRead } from '../../utils/notificationTarget';
import { useTheme } from '../../context/ThemeContext';

const CATEGORY_LABELS = {
  EVENT_UPDATES: 'Events',
  REGISTRATIONS: 'Registrations',
  CANCELLATIONS: 'Cancellations',
  REMINDERS: 'Reminders',
  SUBSCRIPTIONS: 'Subscriptions',
  PAYMENTS: 'Payments',
  SYSTEM: 'Other',
};

function categoryLabel(value) {
  const key = String(value || 'SYSTEM').toUpperCase();
  return CATEGORY_LABELS[key] || key.replaceAll('_', ' ');
}

export default function NotificationCard({ item, selected = false, focused = false, onSelect, onMarkRead, onMarkUnread, onDelete, onView }) {
  const { formatDateTime } = useTheme();
  const Icon = notificationIcon(item.type);
  const isRead = isNotificationRead(item);
  const relatedLabel = item.relatedLabel || item.event?.title || (item.order?.orderNumber ? `Order ${item.order.orderNumber}` : '');
  const open = (event) => {
    if (event.target.closest('button, a, label, input')) return;
    onView(item);
  };

  return <article
    id={`notification-${item.id}`}
    className={`notification-card ${isRead ? 'is-read' : 'is-unread'} ${focused ? 'is-focused' : ''}`}
    onClick={open}
  >
    <label className="notification-select" aria-label={`Select ${item.title}`} onClick={(event) => event.stopPropagation()}>
      <input type="checkbox" checked={selected} onChange={(event) => onSelect(item.id, event.target.checked)}/>
    </label>
    <span className="notification-symbol"><Icon size={18}/></span>
    <div className="notification-copy">
      <div className="notification-row-title">
        <button type="button" className="notification-title-button" onClick={(event) => { event.stopPropagation(); onView(item); }} aria-label={`Open ${item.title}`}><strong>{item.title}</strong></button>
        <span className={`notification-type notification-category-${String(item.category || 'SYSTEM').toLowerCase()}`}>{categoryLabel(item.category)}</span>
        {!isRead && <span className="unread-pill">Unread</span>}
      </div>
      <p>{item.message}</p>
      <small>{formatDateTime(item.createdAt)}{item.updatedAt && item.updatedAt !== item.createdAt ? ` · updated ${formatDateTime(item.updatedAt)}` : ''}</small>
      {relatedLabel && <button type="button" className="notification-related" onClick={(event) => { event.stopPropagation(); onView(item); }}>
        <CalendarDays size={13}/>{relatedLabel}<ExternalLink size={12}/>
      </button>}
      {item.relatedMissing && <small className="notification-related-missing">The linked item is no longer available. This notification still opens in your inbox.</small>}
    </div>
    <div className="notification-card-actions" onClick={(event) => event.stopPropagation()}>
      {isRead
        ? <button type="button" className="btn btn-outline btn-sm" onClick={() => onMarkUnread(item)} title="Mark as unread"><RotateCcw size={14}/> Unread</button>
        : <button type="button" className="btn btn-outline btn-sm" onClick={() => onMarkRead(item)} title="Mark as read"><Check size={14}/> Read</button>}
      <button type="button" className="btn btn-outline btn-sm btn-icon-danger" onClick={() => onDelete(item)} title="Delete notification" aria-label={`Delete ${item.title}`}><Trash2 size={14}/></button>
    </div>
  </article>;
}
