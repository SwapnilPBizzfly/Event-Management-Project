import React from 'react';
import { CalendarDays, Check, ExternalLink, RotateCcw, Trash2 } from 'lucide-react';
import { notificationIcon } from './NotificationItem';
import { isNotificationRead } from '../../utils/notificationTarget';

export default function NotificationCard({ item, selected = false, focused = false, onSelect, onMarkRead, onMarkUnread, onDelete, onView }) {
  const Icon = notificationIcon(item.type);
  const isRead = isNotificationRead(item);
  const open = (event) => {
    if (event.target.closest('button, a, label, input')) return;
    onView(item);
  };

  return <article
    id={`notification-${item.id}`}
    className={`notification-card ${isRead ? 'is-read' : 'is-unread'} ${focused ? 'is-focused' : ''}`}
    onClick={open}
  >
    <label className="notification-select" aria-label={`Select ${item.title}`} onClick={(event) => event.stopPropagation()}><input type="checkbox" checked={selected} onChange={(event) => onSelect(item.id, event.target.checked)}/></label>
    <span className="notification-symbol"><Icon size={18}/></span>
    <div className="notification-copy">
      <div className="notification-row-title">
        <button type="button" className="notification-title-button" onClick={(event) => { event.stopPropagation(); onView(item); }} aria-label={`Open ${item.title}`}><strong>{item.title}</strong></button>
        <span className="notification-type">{String(item.category || 'SYSTEM').replaceAll('_', ' ')}</span>
        {!isRead && <span className="unread-pill">Unread</span>}
      </div>
      <p>{item.message}</p>
      <small>{new Date(item.createdAt).toLocaleString()}{item.updatedAt && item.updatedAt !== item.createdAt ? ` · updated ${new Date(item.updatedAt).toLocaleString()}` : ''}</small>
      {item.event && <button type="button" className="notification-related" onClick={(event) => { event.stopPropagation(); onView(item); }}><CalendarDays size={13}/>{item.event.title}<ExternalLink size={12}/></button>}
    </div>
    <div className="notification-card-actions" onClick={(event) => event.stopPropagation()}>
      {isRead
        ? <button type="button" className="btn btn-outline btn-sm" onClick={() => onMarkUnread(item)} title="Mark as unread"><RotateCcw size={14}/> Unread</button>
        : <button type="button" className="btn btn-outline btn-sm" onClick={() => onMarkRead(item)} title="Mark as read"><Check size={14}/> Read</button>}
      <button type="button" className="btn btn-outline btn-sm btn-icon-danger" onClick={() => onDelete(item)} title="Delete notification" aria-label={`Delete ${item.title}`}><Trash2 size={14}/></button>
    </div>
  </article>;
}
