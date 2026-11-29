import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { notificationService } from '../../services/notificationService';
import { ErrorState } from '../common/ui';
import NotificationDropdown from './NotificationDropdown';
import { isNotificationRead, notificationDestination } from '../../utils/notificationTarget';
import { notifyNotificationsChanged, subscribeToNotifications } from '../../utils/notificationEvents';
import { isOrganizer } from '../../utils/roles';

export default function NotificationBell({ user, onOpen }) {
  const navigate = useNavigate();
  const container = useRef(null);
  const sourceId = useId();
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const userId = user?.id;
  const organizer = isOrganizer(user?.role);
  const notificationPath = organizer ? '/organizer/notifications' : '/participant/notifications';
  const close = useCallback(() => setOpen(false), []);

  const load = useCallback(async () => {
    if (!userId) return;
    try {
      const [list, count] = await Promise.all([
        notificationService.list({ limit: 8, sort: 'newest' }),
        notificationService.unreadCount(),
      ]);
      setItems(list?.notifications || []);
      setUnread(Number(count) || 0);
      setError('');
    } catch (requestError) {
      setError(requestError.message || 'Notifications could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) {
      setItems([]);
      setUnread(0);
      setLoading(false);
      setError('');
      return undefined;
    }

    let active = true;
    const refresh = () => { if (active) load(); };
    refresh();
    const interval = setInterval(refresh, 45_000);
    const unsubscribe = subscribeToNotifications((source) => {
      if (source !== sourceId) refresh();
    });
    return () => { active = false; clearInterval(interval); unsubscribe(); };
  }, [userId, load, sourceId]);

  const markRead = useCallback((item) => {
    if (!item || isNotificationRead(item)) return Promise.resolve();
    const readAt = new Date().toISOString();
    setItems((rows) => rows.map((row) => row.id === item.id ? { ...row, readAt, isRead: true } : row));
    setUnread((value) => Math.max(0, value - 1));
    return notificationService.markRead(item.id)
      .then(() => notifyNotificationsChanged(sourceId))
      .catch((requestError) => {
        setItems((rows) => rows.map((row) => row.id === item.id ? { ...row, readAt: item.readAt, isRead: Boolean(item.isRead) } : row));
        setUnread((value) => value + 1);
        setError(requestError.message || 'Could not mark this notification as read.');
        load();
      });
  }, [load, sourceId]);

  const markAllRead = useCallback(() => {
    const hasUnread = items.some((item) => !isNotificationRead(item));
    if (!hasUnread) return Promise.resolve();
    const readAt = new Date().toISOString();
    setItems((rows) => rows.map((row) => ({ ...row, readAt: row.readAt || readAt, isRead: true })));
    setUnread(0);
    return notificationService.markAllRead()
      .then(() => notifyNotificationsChanged(sourceId))
      .catch((requestError) => {
        setError(requestError.message || 'Could not mark all notifications as read.');
        load();
      });
  }, [items, load, sourceId]);

  const toggleOpen = () => {
    if (open) {
      close();
      return;
    }
    onOpen?.();
    setOpen(true);
  };

  const openNotification = (item) => {
    void markRead(item);
    close();
    const destination = notificationDestination(item, { organizer, basePath: notificationPath });
    const current = `${window.location.pathname}${window.location.search}`;
    if (destination === current) {
      window.dispatchEvent(new window.CustomEvent('eventora:focus-notification', { detail: { id: item.id } }));
      return;
    }
    navigate(destination);
  };

  if (!user) return null;
  return <div className="topbar-action-wrap notification-menu" ref={container}>
    <button
      type="button"
      className="icon-button notification-button"
      onClick={toggleOpen}
      aria-label="Notifications"
      aria-expanded={open}
      aria-haspopup="dialog"
    >
      <Bell size={18}/>{unread > 0 && <span className="unread-dot">{unread > 99 ? '99+' : unread}</span>}
    </button>
    <NotificationDropdown
      open={open}
      notifications={items}
      loading={loading}
      error={error}
      unreadCount={unread}
      onClose={close}
      onRetry={load}
      onMarkAllRead={markAllRead}
      onMarkRead={markRead}
      onOpen={openNotification}
      notificationPath={notificationPath}
      containerRef={container}
    />
  </div>;
}
