import React, { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCheck, Inbox } from 'lucide-react';
import NotificationItem from './NotificationItem';
import { ErrorState, LoadingState, EmptyState } from '../common/ui';

export default function NotificationDropdown({ open, notifications = [], loading = false, error = '', unreadCount = 0, onClose, onRetry, onMarkAllRead, onMarkRead, onOpen, notificationPath, containerRef }) {
  const fallback = useRef(null);
  const scope = containerRef || fallback;

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event) => { if (scope.current && !scope.current.contains(event.target)) onClose?.(); };
    const onKey = (event) => { if (event.key === 'Escape') onClose?.(); };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose, scope]);

  if (!open) return null;

  return <div className="notification-popover notification-dropdown" ref={fallback} role="dialog" aria-label="Notifications">
    <div className="notification-heading">
      <div><strong>Notifications</strong><small>{unreadCount} unread</small></div>
      {unreadCount > 0 && <button type="button" onClick={onMarkAllRead}><CheckCheck size={14}/> Mark all read</button>}
    </div>
    <div className="notification-dropdown-list">
      {error ? <ErrorState message={error} onRetry={onRetry}/>
        : loading ? <LoadingState label="Loading notifications…"/>
          : notifications.length ? notifications.map((item) => <NotificationItem key={item.id} item={item} onOpen={onOpen} onMarkRead={onMarkRead}/>)
            : <EmptyState icon={Inbox} title="You’re all caught up." body="Event updates will appear here."/>}
    </div>
    <Link className="notification-view-all" to={notificationPath} onClick={onClose}>View all notifications <ArrowRight size={14}/></Link>
  </div>;
}
