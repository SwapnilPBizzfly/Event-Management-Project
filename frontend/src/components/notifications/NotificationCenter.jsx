import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Bell, CalendarCheck2, CheckCheck, Inbox, MailOpen, Trash2 } from 'lucide-react';
import { notificationService } from '../../services/notificationService';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../context/ToastContext';
import {
  DashboardHeader,
  StatCard,
  Pagination,
  ConfirmationModal,
  ErrorState,
  EmptyState,
  Skeleton,
} from '../common/ui';
import NotificationFilters from './NotificationFilters';
import NotificationCard from './NotificationCard';
import { isNotificationRead, notificationDestination, notificationFocusId } from '../../utils/notificationTarget';
import { notifyNotificationsChanged, subscribeToNotifications } from '../../utils/notificationEvents';
import { isOrganizer } from '../../utils/roles';

const defaults = { q: '', category: 'ALL', status: 'ALL', sort: 'newest', from: '', to: '', page: 1, limit: 10 };
const initialData = {
  notifications: [],
  pagination: { page: 1, pages: 1, total: 0 },
  stats: { total: 0, unread: 0, read: 0, today: 0 },
};

function actionNotice(verb, result, fallback) {
  const updated = result?.updated ?? result?.deleted ?? fallback;
  const skipped = Number(result?.skipped || 0);
  if (skipped) return `${updated} notification${updated === 1 ? '' : 's'} ${verb}; ${skipped} could not be updated.`;
  return `${updated} notification${updated === 1 ? '' : 's'} ${verb}.`;
}

export default function NotificationCenter() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const notify = useToast();
  const sourceId = useId();
  const requestSequence = useRef(0);
  const selectAllRef = useRef(null);
  const focusedId = notificationFocusId(searchParams);
  const [filters, setFilters] = useState(defaults);
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [focusedNotice, setFocusedNotice] = useState(null);
  const [data, setData] = useState(initialData);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState([]);
  const [confirmation, setConfirmation] = useState(null);
  const organizer = isOrganizer(user?.role);
  const dashboardPath = organizer ? '/organizer/dashboard' : '/participant/dashboard';
  const inboxPath = organizer ? '/organizer/notifications' : '/participant/notifications';

  const dateRangeValid = !filters.from || !filters.to || new Date(filters.from) <= new Date(filters.to);
  const hasListFilters = Boolean(filters.q || filters.category !== 'ALL' || filters.from || filters.to || filters.sort !== 'newest');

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
    const sequence = ++requestSequence.current;
    if (!dateRangeValid) {
      setError('The from date must be on or before the to date.');
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const result = await notificationService.list(query);
      let focused = null;
      if (focusedId && !result.notifications.some((row) => row.id === focusedId)) {
        try {
          const focusedResult = await notificationService.list({ notificationId: focusedId, page: 1, limit: 1 });
          focused = focusedResult.notifications[0] || null;
        } catch {
          focused = null;
        }
      }
      if (sequence !== requestSequence.current) return;
      setData(result);
      setError('');
      setSelected([]);
      setFocusedNotice(focused);
    } catch (requestError) {
      if (sequence !== requestSequence.current) return;
      setError(requestError.message || 'Notifications could not be loaded.');
    } finally {
      if (sequence === requestSequence.current) setLoading(false);
    }
  }, [query, focusedId, dateRangeValid]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => subscribeToNotifications((source) => {
    if (source !== sourceId) load();
  }), [load, sourceId]);

  useEffect(() => {
    if (!focusedId || loading) return;
    document.getElementById(`notification-${focusedId}`)?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  }, [focusedId, loading, data.notifications, focusedNotice]);

  useEffect(() => {
    const handler = (event) => {
      const id = event?.detail?.id;
      if (!id) return;
      document.getElementById(`notification-${id}`)?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
    };
    window.addEventListener('eventora:focus-notification', handler);
    return () => window.removeEventListener('eventora:focus-notification', handler);
  }, []);

  async function perform(action, message) {
    setBusy(true);
    try {
      const result = await action();
      notify(typeof message === 'function' ? message(result) : message);
      notifyNotificationsChanged(sourceId);
      await load();
      return result;
    } catch (requestError) {
      const messageText = requestError.message || 'The notification action failed.';
      setError(messageText);
      notify(messageText, 'error');
      return null;
    } finally {
      setBusy(false);
    }
  }

  function markReadLocally(item) {
    if (isNotificationRead(item)) return;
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
    setFocusedNotice((current) => current?.id === item.id ? { ...current, readAt, isRead: true } : current);
    void notificationService.markRead(item.id)
      .then(() => notifyNotificationsChanged(sourceId))
      .catch((requestError) => {
        notify(requestError.message || 'Could not mark notification as read.', 'error');
        load();
      });
  }

  function openNotification(item) {
    const destination = notificationDestination(item, { organizer, basePath: inboxPath });
    markReadLocally(item);
    if (destination === `${inboxPath}?notification=${encodeURIComponent(item.id)}`) {
      document.getElementById(`notification-${item.id}`)?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
      return;
    }
    navigate(destination);
  }

  const toggle = (id, checked) => setSelected((current) => checked ? [...new Set([...current, id])] : current.filter((item) => item !== id));
  const pageIds = data.notifications.map((item) => item.id);
  const allSelected = pageIds.length > 0 && pageIds.every((id) => selected.includes(id));

  useEffect(() => {
    if (selectAllRef.current) selectAllRef.current.indeterminate = selected.length > 0 && !allSelected;
  }, [selected, allSelected]);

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
      const count = ids.length;
      const action = count === 1 ? () => notificationService.remove(ids[0]) : () => notificationService.bulkDelete(ids);
      setConfirmation(null);
      perform(action, (result) => actionNotice('deleted', result, count));
    },
    onCancel: () => setConfirmation(null),
  });

  const stats = data.stats || initialData.stats;
  const isEmptyResult = !data.notifications.length && !loading && !error;
  const noNotificationsYet = isEmptyResult && stats.total === 0 && filters.status === 'ALL' && !hasListFilters;

  return <section className="dashboard-page notification-page">
    <DashboardHeader
      eyebrow="STAY IN THE LOOP"
      title="Notifications"
      description="Stay updated with your latest activities and important updates."
      breadcrumbs={[{ label: 'Dashboard', to: dashboardPath }, { label: 'Notifications' }]}
      actions={stats.unread > 0 && <button
        type="button"
        className="btn btn-outline"
        disabled={busy}
        onClick={() => perform(() => notificationService.markAllRead(), 'All notifications marked as read.')}
      ><CheckCheck size={16}/> Mark all read</button>}
    />
    <div className="notification-stats">
      <StatCard label="Total Notifications" value={stats.total} icon={Bell}/>
      <StatCard label="Unread" value={stats.unread} icon={MailOpen} tone="amber"/>
      <StatCard label="Read" value={stats.read} icon={CheckCheck} tone="green"/>
      <StatCard label="Today" value={stats.today} icon={CalendarCheck2} tone="violet"/>
    </div>
    <div className="dashboard-panel notification-center-panel">
      <div className="notification-tabs" role="tablist" aria-label="Notification status">
        {['ALL', 'UNREAD', 'READ'].map((status) => <button
          key={status}
          type="button"
          role="tab"
          aria-selected={filters.status === status}
          className={filters.status === status ? 'active' : ''}
          onClick={() => setTab(status)}
        >
          {status === 'ALL' ? 'All' : status.charAt(0) + status.slice(1).toLowerCase()}
          <span>{status === 'ALL' ? stats.total : status === 'UNREAD' ? stats.unread : stats.read}</span>
        </button>)}
      </div>
      <NotificationFilters filters={filters} onChange={setFilters} onClear={clearFilters}/>
      <div className="notification-bulkbar">
        <label className="notification-select-all">
          <input
            ref={selectAllRef}
            type="checkbox"
            checked={allSelected}
            disabled={!pageIds.length || busy}
            onChange={(event) => setSelected((current) => event.target.checked
              ? [...new Set([...current, ...pageIds])]
              : current.filter((id) => !pageIds.includes(id)))}
          />
          Select all on this page
        </label>
        <span>{selected.length} selected</span>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          disabled={!selected.length || busy}
          onClick={() => perform(
            () => notificationService.bulkRead(selected),
            (result) => actionNotice('marked as read', result, selected.length),
          )}
        ><CheckCheck size={14}/> Mark selected read</button>
        <button
          type="button"
          className="btn btn-outline btn-sm btn-icon-danger"
          disabled={!selected.length || busy}
          onClick={() => askDelete(selected)}
        ><Trash2 size={14}/> Delete selected</button>
      </div>
      {error ? <ErrorState message={error} onRetry={load}/>
        : loading ? <Skeleton rows={5} className="notification-skeleton"/>
          : isEmptyResult ? <EmptyState
            icon={Inbox}
            title="No notifications found."
            body={noNotificationsYet
              ? 'You are all caught up. New registrations, events, payments and subscription activity will appear here.'
              : 'No notifications match the selected tab and filters.'}
            action={noNotificationsYet ? null : <button type="button" className="btn btn-outline btn-sm" onClick={clearFilters}>Clear Filters</button>}
          />
            : <div className="notification-list">
              {focusedNotice && !data.notifications.some((row) => row.id === focusedNotice.id) && <div className="notification-focus-banner">
                <div><strong>Selected notification</strong><p>This notification is outside the current filters. You can open it here or clear filters to see it in the list.</p></div>
                <button type="button" className="btn btn-outline btn-sm" onClick={clearFilters}>Clear filters</button>
              </div>}
              {focusedNotice && !data.notifications.some((row) => row.id === focusedNotice.id) && <NotificationCard
                key={`focused-${focusedNotice.id}`}
                item={focusedNotice}
                selected={selected.includes(focusedNotice.id)}
                focused={focusedId === focusedNotice.id}
                onSelect={toggle}
                onMarkRead={(target) => perform(() => notificationService.markRead(target.id), 'Notification marked as read.')}
                onMarkUnread={(target) => perform(() => notificationService.markUnread(target.id), 'Notification marked as unread.')}
                onDelete={(target) => askDelete([target])}
                onView={openNotification}
              />}
              {data.notifications.map((item) => <NotificationCard
                key={item.id}
                item={item}
                selected={selected.includes(item.id)}
                focused={focusedId === item.id}
                onSelect={toggle}
                onMarkRead={(target) => perform(() => notificationService.markRead(target.id), 'Notification marked as read.')}
                onMarkUnread={(target) => perform(() => notificationService.markUnread(target.id), 'Notification marked as unread.')}
                onDelete={(target) => askDelete([target])}
                onView={openNotification}
              />)}
            </div>}
      {!error && <Pagination page={data.pagination.page} pages={data.pagination.pages} total={data.pagination.total} limit={filters.limit} onPage={(page) => setFilters((current) => ({ ...current, page }))}/>}
    </div>
    <ConfirmationModal {...confirmation}/>
  </section>;
}
