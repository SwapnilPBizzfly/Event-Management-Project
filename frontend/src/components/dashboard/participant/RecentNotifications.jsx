import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Bell, Check } from 'lucide-react';
import { notificationIcon } from '../../notifications/NotificationItem';
import { isNotificationRead, notificationDestination } from '../../../utils/notificationTarget';
import { notifyNotificationsChanged } from '../../../utils/notificationEvents';
import { notificationService } from '../../../services/notificationService';
import { useTheme } from '../../../context/ThemeContext';
import { EmptyState, Skeleton } from '../../common/ui';

export default function RecentNotifications({ notifications = [], unreadCount = 0, loading = false }) {
  const { formatDate } = useTheme();
  const navigate = useNavigate();

  function timeAgo(value) {
    if (!value) return '';
    const minutes = Math.floor((Date.now() - new Date(value).getTime()) / 60000);
    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}d ago`;
    return formatDate(value);
  }
  const [busyId, setBusyId] = useState(null);

  async function markRead(item) {
    setBusyId(item.id);
    try {
      await notificationService.markRead(item.id);
      notifyNotificationsChanged('participant-dashboard');
    } catch {
      // The notification bell owns retry UI; keep the dashboard interaction quiet.
    } finally {
      setBusyId(null);
    }
  }

  function open(item) {
    if (!isNotificationRead(item)) markRead(item);
    navigate(notificationDestination(item));
  }

  return (
    <section className="dashboard-panel participant-inbox-panel" aria-labelledby="participant-inbox-title">
      <div className="panel-heading">
        <div>
          <span className="eyebrow dark-eyebrow">YOUR INBOX</span>
          <h2 id="participant-inbox-title">
            Recent notifications
            {unreadCount > 0 && <span className="participant-unread-badge">{unreadCount}</span>}
          </h2>
        </div>
        <Link to="/participant/notifications">View all <ArrowRight size={14} /></Link>
      </div>

      {loading ? (
        <Skeleton rows={3} />
      ) : notifications.length ? (
        <div className="participant-notification-list">
          {notifications.slice(0, 4).map((item) => {
            const Icon = notificationIcon(item.type);
            const read = isNotificationRead(item);
            return (
              <article className={`participant-notification ${read ? 'is-read' : 'is-unread'}`} key={item.id}>
                <button type="button" className="participant-notification-main" aria-label={`Open ${item.title}`} onClick={() => open(item)}>
                  <span className="participant-notification-icon"><Icon size={17} aria-hidden="true" /></span>
                  <span className="participant-notification-copy">
                    <strong>{item.title}</strong>
                    <span>{item.message}</span>
                    <small>{timeAgo(item.createdAt)}</small>
                  </span>
                </button>
                {!read && (
                  <button
                    type="button"
                    className="participant-notification-read"
                    aria-label={`Mark ${item.title} as read`}
                    title="Mark as read"
                    disabled={busyId === item.id}
                    onClick={() => markRead(item)}
                  ><Check size={15} /></button>
                )}
                <span className="participant-notification-dot" aria-hidden="true" />
              </article>
            );
          })}
        </div>
      ) : (
        <EmptyState
          icon={Bell}
          title="Your inbox is clear."
          body="Event updates and registration confirmations will appear here."
          action={<Link className="btn btn-outline btn-sm" to="/participant/events">Browse events</Link>}
        />
      )}
    </section>
  );
}
