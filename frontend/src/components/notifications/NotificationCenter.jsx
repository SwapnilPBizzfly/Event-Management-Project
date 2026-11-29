import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Bell, CalendarCheck2, CheckCheck, Inbox, MailOpen, Trash2 } from 'lucide-react';
import { notificationService } from '../../services/notificationService';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../context/ToastContext';
import { DashboardHeader, StatCard, Pagination, ConfirmationModal, LoadingState, ErrorState, EmptyState } from '../common/ui';
import NotificationFilters from './NotificationFilters';
import NotificationCard from './NotificationCard';
import { isNotificationRead, notificationDestination } from '../../utils/notificationTarget';
import { notifyNotificationsChanged, subscribeToNotifications } from '../../utils/notificationEvents';
import { isOrganizer } from '../../utils/roles';

const defaults = { q: '', category: 'ALL', status: 'ALL', sort: 'newest', from: '', to: '', page: 1, limit: 10 };

export default function NotificationCenter() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const notify = useToast();
  const sourceId = useId();
  const focusedId = searchParams.get('notification');
  const [filters, setFilters] = useState(defaults);
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [data, setData] = useState({ notifications: [], pagination: { page: 1, pages: 1, total: 0 }, stats: { total: 0, unread: 0, read: 0, today: 0 } });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState([]);
  const [confirmation, setConfirmation] = useState(null);
  const organizer = isOrganizer(user?.role);
  const dashboardPath = organizer ? '/organizer/dashboard' : '/participant/dashboard';
  const inboxPath = organizer ? '/organizer/notifications' : '/participant/notifications';

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(filters.q), 250);
    return () => clearTimeout(timer);
  }, [filters.q]);

  const query = useMemo(() => ({
    q: debouncedQuery,
    category: filters.category,
    status: filters.status,
    sort: filters.sort,
    from: filters.from,
    to: filters.to,
    page: filters.page,
    limit: filters.limit,
  }), [debouncedQuery, filters.category, filters.status, filters.sort, filters.from, filters.to, filters.page, filters.limit]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await notificationService.list(query);
      setData(result);
      setError('');
      setSelected([]);
    } catch (requestError) {
      setError(requestError.message || 'Notifications could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => subscribeToNotifications((source) => {
    if (source !== sourceId) load();
  }), [load, sourceId]);

  useEffect(() => {
    if (!focusedId || loading) return;
    document.getElementById(`notification-${focusedId}`)?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  }, [focusedId, loading, data.notifications]);

  async function perform(action, message) {
    try {
      await action();
      notify(message);
      notifyNotificationsChanged(sourceId);
      await load();
    } catch (requestError) {
      setError(requestError.message || 'The notification action failed.');
      notify(requestError.message || 'The notification action failed.', 'error');
    }
  }

  function openNotification(item) {
    if (!isNotificationRead(item)) {
      const readAt = new Date().toISOString();
      setData((current) => ({
        ...current,
        notifications: current.notifications.map((row) => row.id === item.id ? { ...row, readAt, isRead: true } : row),
        stats: {
          ...current.stats,
          unread: Math.max(0, Number(current.stats.unread || 0) - 1),
          read: Number(current.stats.read || 0) + 1,
        },
      }));
      void notificationService.markRead(item.id)
        .then(() => notifyNotificationsChanged(sourceId))
        .catch(() => load());
    }
    navigate(notificationDestination(item, { organizer, basePath: inboxPath }));
  }

  const toggle = (id, checked) => setSelected((current) => checked ? [...new Set([...current, id])] : current.filter((item) => item !== id));
  const pageIds = data.notifications.map((item) => item.id);
  const allSelected = pageIds.length > 0 && pageIds.every((id) => selected.includes(id));
  const setTab = (status) => setFilters((current) => ({ ...current, status, page: 1 }));
  const clearFilters = () => { setFilters(defaults); setDebouncedQuery(''); };
  const askDelete = (items) => setConfirmation({
    open: true,
    title: items.length === 1 ? 'Delete this notification?' : `Delete ${items.length} notifications?`,
    description: 'Only the notification record is removed. Your events, registrations and history stay intact.',
    confirmLabel: 'Delete',
    danger: true,
    onConfirm: () => {
      const ids = items.map((item) => typeof item === 'string' ? item : item.id);
      const action = ids.length === 1 ? () => notificationService.remove(ids[0]) : () => notificationService.bulkDelete(ids);
      setConfirmation(null);
      perform(action, `${ids.length} notification${ids.length === 1 ? '' : 's'} deleted.`);
    },
    onCancel: () => setConfirmation(null),
  });

  const stats = data.stats || { total: 0, unread: 0, read: 0, today: 0 };
  return <section className="dashboard-page notification-page">
    <DashboardHeader
      eyebrow="STAY IN THE LOOP"
      title="Notifications"
      description="Stay updated with your latest activities and important updates."
      breadcrumbs={[{ label: 'Dashboard', to: dashboardPath }, { label: 'Notifications' }]}
      actions={stats.unread > 0 && <button type="button" className="btn btn-outline" onClick={() => perform(() => notificationService.markAllRead(), 'All notifications marked as read.')}><CheckCheck size={16}/> Mark all read</button>}
    />
    <div className="notification-stats">
      <StatCard label="Total Notifications" value={stats.total} icon={Bell}/>
      <StatCard label="Unread" value={stats.unread} icon={MailOpen} tone="amber"/>
      <StatCard label="Read" value={stats.read} icon={CheckCheck} tone="green"/>
      <StatCard label="Today" value={stats.today} icon={CalendarCheck2} tone="violet"/>
    </div>
    <div className="dashboard-panel notification-center-panel">
      <div className="notification-tabs" role="tablist" aria-label="Notification status">
        {['ALL', 'UNREAD', 'READ'].map((status) => <button key={status} type="button" role="tab" aria-selected={filters.status === status} className={filters.status === status ? 'active' : ''} onClick={() => setTab(status)}>{status === 'ALL' ? 'All' : status.charAt(0) + status.slice(1).toLowerCase()}<span>{status === 'ALL' ? stats.total : status === 'UNREAD' ? stats.unread : stats.read}</span></button>)}
      </div>
      <NotificationFilters filters={filters} onChange={(next) => setFilters(next)} onClear={clearFilters}/>
      <div className="notification-bulkbar">
        <label className="notification-select-all"><input type="checkbox" checked={allSelected} disabled={!pageIds.length} onChange={(event) => setSelected((current) => event.target.checked ? [...new Set([...current, ...pageIds])] : current.filter((id) => !pageIds.includes(id)))}/> Select all on this page</label>
        <span>{selected.length} selected</span>
        <button type="button" className="btn btn-outline btn-sm" disabled={!selected.length} onClick={() => perform(() => notificationService.bulkRead(selected), `${selected.length} notifications marked as read.`)}><CheckCheck size={14}/> Mark selected read</button>
        <button type="button" className="btn btn-outline btn-sm btn-icon-danger" disabled={!selected.length} onClick={() => askDelete(selected)}><Trash2 size={14}/> Delete selected</button>
      </div>
      {error ? <ErrorState message={error} onRetry={load}/>
        : loading ? <LoadingState label="Loading notifications…"/>
          : data.notifications.length ? <div className="notification-list">{data.notifications.map((item) => <NotificationCard
            key={item.id}
            item={item}
            selected={selected.includes(item.id)}
            focused={focusedId === item.id}
            onSelect={toggle}
            onMarkRead={(target) => perform(() => notificationService.markRead(target.id), 'Notification marked as read.')}
            onMarkUnread={(target) => perform(() => notificationService.markUnread(target.id), 'Notification marked as unread.')}
            onDelete={(target) => askDelete([target])}
            onView={openNotification}
          />)}</div>
            : <EmptyState icon={Inbox} title="No notifications found." body="Try changing the filters, or check back after an event update."/>}
      {!error && <Pagination page={data.pagination.page} pages={data.pagination.pages} total={data.pagination.total} limit={filters.limit} onPage={(page) => setFilters((current) => ({ ...current, page }))}/>}
    </div>
    <ConfirmationModal {...confirmation}/>
  </section>;
}
