import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Activity, ArrowRight, CalendarClock, CalendarDays, CheckCircle2, Clock, CreditCard, MessageSquareText, Plus, RefreshCw, Search, Ticket, Trash2, Users, XCircle } from 'lucide-react';
import { eventService } from '../../services/eventService';
import { organizerService } from '../../services/organizerService';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../hooks/useAuth';
import ProfileCard from '../../components/dashboard/ProfileCard';
import { AnalyticsPanels } from '../../components/dashboard/AnalyticsCharts';
import EventImage from '../../components/common/EventImage';
import Modal from '../../components/common/Modal';
import { ConfirmationModal, DashboardHeader, EmptyState, ErrorState, Pagination, Skeleton } from '../../components/common/ui';
import { useDashboardSection } from '../../hooks/useDashboardSection';
import { api } from '../../services/api';
import { useTheme } from '../../context/ThemeContext';
import '../../styles/organizer-dashboard.css';

const messageOf = (value) => typeof value === 'string' ? value : value?.message || 'Please try again.';

function Shell({children}) { return <div className="organizer-page organizer-content">{children}<footer className="organizer-footer"><span>For the love of getting together.</span><span>Eventora events</span></footer></div>; }
function Header({eyebrow, title, action}) { return <div className="dash-head"><div><div className="eyebrow dark-eyebrow">{eyebrow}</div><h1>{title}</h1></div>{action}</div>; }
function Notice({children}) { return children ? <div className="notice" role="status">{children}</div> : null; }

function OrganizerStatTile({ label, value, hint, icon: Icon, to }) {
  return <Link className="stat-card organizer-stat-card" to={to}>
    <span className="organizer-stat-top">
      <span className="organizer-stat-icon" aria-hidden="true"><Icon size={18} strokeWidth={1.9}/></span>
      <span className="organizer-stat-label">{label}</span>
    </span>
    <strong>{value ?? 0}</strong>
    <small>{hint}</small>
  </Link>;
}

function DashboardSection({ eyebrow, title, action, loading, error, onRetry, empty, isEmpty = false, skeletonRows = 4, className = '', children }) {
  return <section className={`dashboard-panel ${className}`.trim()}>
    <div className="panel-heading"><div><span className="eyebrow dark-eyebrow">{eyebrow}</span><h2>{title}</h2></div>{action}</div>
    {error ? <ErrorState message={error} onRetry={onRetry}/>
      : loading ? <Skeleton rows={skeletonRows}/>
      : isEmpty ? <p className="muted-copy">{empty}</p>
      : children}
  </section>;
}

export function Organizer() {
  const { user } = useAuth();
  const { formatCurrency: money, formatDateTime: formatDate } = useTheme();
  const [range, setRange] = useState({ startDate: '', endDate: '' });
  const [revision, setRevision] = useState(0);
  const params = useMemo(() => Object.fromEntries(Object.entries(range).filter(([, value]) => value)), [range]);
  const paramsKey = JSON.stringify(params);

  // Each widget owns its request, loading state and retry button. A payment or
  // notification failure can never hide the event/registration statistics.
  const stats = useDashboardSection(() => organizerService.dashboard(params), [paramsKey, revision]);
  const finance = useDashboardSection(() => api.get('/payments/organizer/analytics').then((response) => response.data.data), [revision]);
  const notices = useDashboardSection(() => api.get('/notifications').then((response) => (response.data.data?.notifications || []).slice(0, 4)), [revision]);
  const profile = useDashboardSection(() => organizerService.profile().catch(() => user), [user?.id, revision]);

  const refreshAll = useCallback(() => setRevision((value) => value + 1), []);

  useEffect(() => {
    const onDataChanged = () => refreshAll();
    const onVisible = () => { if (document.visibilityState === 'visible') refreshAll(); };
    window.addEventListener('eventora:data-changed', onDataChanged);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('eventora:data-changed', onDataChanged);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refreshAll]);

  const data = stats.data;
  const account = profile.data || user;
  const latestActivity = data?.activities?.[0];
  const upcomingEvents = (data?.events || []).filter((event) => event.derivedStatus === 'UPCOMING');
  const hasRange = Boolean(range.startDate || range.endDate);
  const statsLoading = stats.loading && !data;

  return <Shell>
    <DashboardHeader
      eyebrow="YOUR EVENTS, AT A GLANCE"
      title="My Dashboard"
      description={`Welcome back, ${account?.name || user?.name}.`}
      actions={<div className="dashboard-header-actions">
        <button type="button" className="btn btn-outline btn-sm" onClick={refreshAll} disabled={stats.loading}>
          <RefreshCw size={15} className={stats.loading ? 'spin' : ''}/> Refresh
        </button>
        <Link className="btn btn-primary organizer-create-btn" to="/organizer/events/create"><Plus size={17}/> Create event</Link>
      </div>}
    />
    <ProfileCard user={account} compact/>

    <div className="dashboard-toolbar">
      <label>From<input type="date" aria-label="Dashboard start date" value={range.startDate} onChange={(event) => setRange((current) => ({ ...current, startDate: event.target.value }))}/></label>
      <label>To<input type="date" aria-label="Dashboard end date" value={range.endDate} onChange={(event) => setRange((current) => ({ ...current, endDate: event.target.value }))}/></label>
      {hasRange && <button type="button" className="btn btn-outline btn-sm" onClick={() => setRange({ startDate: '', endDate: '' })}>Clear dates</button>}
      <span className="dashboard-toolbar-hint">Counts are scoped to your events and the selected period.</span>
    </div>

    <div className="dashboard-quick-actions" aria-label="Quick actions">
      <Link to="/organizer/events/create"><Plus size={16}/> Create event</Link>
      <Link to="/organizer/events"><CalendarDays size={16}/> Manage events</Link>
      <Link to="/organizer/attendees"><Users size={16}/> Attendees</Link>
      <Link to="/organizer/finance"><CreditCard size={16}/> Finance</Link>
    </div>

    {stats.error ? <ErrorState message={stats.error} onRetry={stats.retry}/>
      : statsLoading ? <div className="organizer-dashboard-skeleton" role="status" aria-label="Loading your dashboard">
        {Array.from({ length: 10 }, (_, index) => <div className="skeleton-tile" key={index}><Skeleton rows={3}/></div>)}
      </div>
      : data && <>
        <div className="stat-grid organizer-stats">
          <OrganizerStatTile label="TOTAL EVENTS" value={data.totalEvents} hint="Events you manage" icon={CalendarDays} to="/organizer/events"/>
          <OrganizerStatTile label="UPCOMING" value={data.upcomingEvents} hint="Not started yet" icon={CalendarClock} to="/organizer/events?status=UPCOMING"/>
          <OrganizerStatTile label="RUNNING" value={data.runningEvents} hint="Happening now" icon={Activity} to="/organizer/events?status=RUNNING"/>
          <OrganizerStatTile label="ENDED" value={data.endedEvents} hint="End time passed" icon={CheckCircle2} to="/organizer/events?status=ENDED"/>
          <OrganizerStatTile label="TOTAL REGISTRATIONS" value={data.totalRegistrations} hint="Active registration records" icon={Ticket} to="/organizer/attendees"/>
          <OrganizerStatTile label="TOTAL PARTICIPANTS" value={data.totalParticipants} hint="Distinct people" icon={Users} to="/organizer/participants"/>
          <OrganizerStatTile label="SUCCESSFUL" value={data.successfulRegistrations} hint="Free or verified paid" icon={CheckCircle2} to="/organizer/attendees"/>
          <OrganizerStatTile label="PENDING" value={data.pendingRegistrations} hint="Awaiting payment" icon={Clock} to="/organizer/attendees"/>
          <OrganizerStatTile label="CANCELLED" value={data.cancelledRegistrations} hint="Cancelled registrations" icon={XCircle} to="/organizer/attendees"/>
          <OrganizerStatTile label="FEEDBACK" value={data.feedbackCount} hint="Submissions received" icon={MessageSquareText} to="/organizer/feedback"/>
        </div>

        <DashboardSection
          eyebrow="FINANCE SNAPSHOT" title="Payments from your events"
          loading={finance.loading} error={finance.error} onRetry={finance.retry}
          isEmpty={!finance.data} empty="Payment records will appear here once an order is placed."
          action={<Link className="organizer-panel-link" to="/organizer/finance">View finance <ArrowRight size={14}/></Link>}
          className="organizer-finance-snapshot"
        >
          {finance.data && <div className="snapshot-grid">
            <div className="snapshot-item"><span>Total revenue</span><strong>{money(finance.data.totalCollection)}</strong></div>
            <div className="snapshot-item"><span>Completed payments</span><strong>{finance.data.paidRegistrations ?? 0}</strong></div>
            <div className="snapshot-item"><span>Pending payments</span><strong>{finance.data.pendingPayments ?? 0}</strong></div>
            <div className="snapshot-item"><span>Refunded</span><strong>{money(finance.data.refundAmount)}</strong></div>
            <div className="snapshot-item"><span>Net revenue</span><strong>{money(finance.data.netRevenue)}</strong></div>
          </div>}
        </DashboardSection>

        <DashboardSection
          eyebrow="RECENT ACTIVITY" title={`${data.activityCount || 0} recorded ${data.activityCount === 1 ? 'action' : 'actions'}`}
          loading={stats.loading} isEmpty={!latestActivity} empty="No activity yet. Event changes and registrations will appear here."
          action={<Link className="organizer-panel-link" to="/organizer/history">View history <ArrowRight size={14}/></Link>}
          className="organizer-activity-card"
        >
          {latestActivity && <div className="organizer-activity-highlight">
            <span className="organizer-activity-type">{(latestActivity.action || latestActivity.activityType || '').replaceAll('_', ' ')}</span>
            <p>{latestActivity.description}</p>
            <time dateTime={latestActivity.createdAt}>{formatDate(latestActivity.createdAt)}</time>
          </div>}
        </DashboardSection>

        <DashboardSection
          eyebrow="YOUR LIBRARY" title="Recent events"
          loading={stats.loading} isEmpty={!(data.recentEvents || []).length} empty="Create an event to see it here."
          action={<Link className="organizer-panel-link" to="/organizer/events">Manage all <ArrowRight size={14}/></Link>}
        >
          <div className="dashboard-list">
            {(data.recentEvents || []).map((event) => <Link className="dashboard-list-row" key={event.id} to={`/organizer/events/${event.id}`}>
              <div><strong>{event.title}</strong><small>{formatDate(event.eventDate)}{event.venueName ? ` · ${event.venueName}` : ''}</small></div>
              <span className={`event-review-badge ${event.derivedStatus?.toLowerCase()}`}>{event.derivedStatus?.toLowerCase()}</span>
            </Link>)}
          </div>
        </DashboardSection>

        <DashboardSection
          eyebrow="COMING UP" title="Upcoming event schedule"
          loading={stats.loading} isEmpty={!(data.upcomingSchedule || []).length} empty="No upcoming events scheduled."
          action={<Link className="organizer-panel-link" to="/organizer/events?status=UPCOMING">See schedule <ArrowRight size={14}/></Link>}
        >
          <div className="dashboard-list">
            {(data.upcomingSchedule || []).map((event) => <Link className="dashboard-list-row" key={event.id} to={`/organizer/events/${event.id}`}>
              <div><strong>{event.title}</strong><small>{formatDate(event.eventDate)}{event.city ? ` · ${event.city}` : ''}</small></div>
              <span className="dashboard-list-meta">{event.capacity} seats</span>
            </Link>)}
          </div>
        </DashboardSection>

        {data.analytics && <AnalyticsPanels analytics={data.analytics}/>}

        <DashboardSection
          eyebrow="REGISTRATION OVERVIEW" title="How events are filling"
          loading={stats.loading} isEmpty={!upcomingEvents.length} empty="Create an event to see its registration progress here."
          action={<Link className="organizer-panel-link" to="/organizer/events">Manage all <ArrowRight size={14}/></Link>}
        >
          <div className="dashboard-list">
            {upcomingEvents.slice(0, 5).map((event) => <div className="dashboard-progress-row" key={event.id}>
              <div className="overview-title"><span className="overview-event-thumb"><EventImage src={event.imageUrl} alt={`Cover for ${event.title}`} fallbackLabel={event.eventType || 'Event'}/></span><span className="overview-event-copy"><strong>{event.title}</strong><span>{event.registrationCount} / {event.capacity} registered</span></span></div>
              <div className="progress-track"><span style={{ width: `${event.capacity ? Math.min(100, Math.round(event.registrationCount / event.capacity * 100)) : 0}%` }}/></div>
            </div>)}
          </div>
        </DashboardSection>

        <DashboardSection
          eyebrow="LATEST ACTIVITY" title="Recent registrations"
          loading={stats.loading} isEmpty={!(data.recentRegistrations || []).length} empty="New registrations will appear here."
          action={<Link className="organizer-panel-link" to="/organizer/attendees">Attendees <ArrowRight size={14}/></Link>}
          className="recent-panel"
        >
          <div className="recent-list">
            {(data.recentRegistrations || []).slice(0, 6).map((row) => <div className="recent-row" key={row.id}>
              <span className="recent-avatar">{row.participant?.name?.[0]?.toUpperCase() || '?'}</span>
              <div><strong>{row.participant?.name || 'Participant'}</strong><small>{row.event?.title || 'Event'} · {formatDate(row.registeredAt)}</small></div>
              <span className={`status ${row.status === 'REGISTERED' ? 'status-live' : 'status-cancel'}`}>{row.status === 'REGISTERED' ? 'Registered' : 'Cancelled'}</span>
            </div>)}
          </div>
        </DashboardSection>

        <DashboardSection
          eyebrow="YOUR EVENTORA INBOX" title="Recent notifications"
          loading={notices.loading} error={notices.error} onRetry={notices.retry}
          isEmpty={!(notices.data || []).length} empty="New event and registration updates will appear here."
          action={<Link className="organizer-panel-link" to="/organizer/notifications">View all <ArrowRight size={14}/></Link>}
          className="recent-panel"
        >
          <div className="recent-list">
            {(notices.data || []).map((item) => <Link className="recent-row dashboard-notification-link" key={item.id} to={item.eventId ? `/organizer/events/${item.eventId}` : '/organizer/notifications'}>
              <span className="recent-avatar">{item.readAt ? <CheckCircle2 size={15}/> : '!'}</span>
              <div><strong>{item.title}</strong><small>{item.message} · {formatDate(item.createdAt)}</small></div>
            </Link>)}
          </div>
        </DashboardSection>
      </>}
  </Shell>;
}

export function ManageEvents() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [data, setData] = useState(null), [filters, setFilters] = useState({ q: '', status: searchParams.get('status') || '', eventType: searchParams.get('eventType') || '', location: '', venue: '', city: '', startDate: '', endDate: '' }), [msg, setMsg] = useState('');
  const [page, setPage] = useState(1);
  const [cancelEvent, setCancelEvent] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [deleteEvent, setDeleteEvent] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [createdEventId, setCreatedEventId] = useState('');
  const notify = useToast();
  async function load(values = filters, nextPage = page) {
    try {
      const query = { ...Object.fromEntries(Object.entries(values).filter(([, value]) => value)), page: nextPage, limit: 10 };
      setData(await organizerService.eventsPage(query));
    } catch (e) { setMsg(messageOf(e)); }
  }
  useEffect(() => { const timer = setTimeout(() => load(filters, page), 200); return () => clearTimeout(timer); }, [filters, page]);
  useEffect(() => {
    const newEventId = location.state?.createdEventId;
    if (!newEventId) return;
    setCreatedEventId(newEventId);
    navigate(`${location.pathname}${location.search}`, { replace: true, state: null });
  }, [location, navigate]);
  function setFilter(key, value) { setFilters((current) => ({ ...current, [key]: value })); setPage(1); }
  async function remove() {
    if (!cancelEvent) return;
    setMsg('');
    setCancelling(true);
    try {
      await eventService.cancel(cancelEvent.id);
      notify('Event cancelled.');
      setCancelEvent(null);
      await load();
    } catch (e) { setMsg(messageOf(e)); }
    finally { setCancelling(false); }
  }
  async function removeEmpty() {
    if (!deleteEvent) return;
    setMsg('');
    setDeleting(true);
    try {
      await eventService.remove(deleteEvent.id);
      notify('Event deleted.');
      setDeleteEvent(null);
      await load();
    } catch (e) { setMsg(messageOf(e)); }
    finally { setDeleting(false); }
  }
  const clear = () => { setFilters({ q: '', status: '', eventType: '', location: '', venue: '', city: '', startDate: '', endDate: '' }); setPage(1); };
  const hasFilters = Object.values(filters).some(Boolean);
  const createdNotice = createdEventId ? <span className="manage-events-created"><CheckCircle2 size={16} aria-hidden="true"/> Event published. <Link to={`/organizer/events/${createdEventId}`}>View event</Link></span> : null;
  const statusNotice = msg && createdNotice ? <>{msg}{createdNotice}</> : (msg || createdNotice);
  return <Shell><Header eyebrow="YOUR EVENT LIBRARY" title={<>Manage <em>events.</em></>} action={<Link className="btn btn-dark" to="/organizer/events/create"><Plus size={17}/> New event</Link>}/><Notice>{statusNotice}</Notice><div className="browse-filters organizer-filters"><label className="global-search"><Search size={17}/><input aria-label="Search events" placeholder="Search event title" value={filters.q} onChange={(e) => setFilter('q', e.target.value)}/></label><label>Status<select aria-label="Filter event status" value={filters.status} onChange={(e) => setFilter('status', e.target.value)}><option value="">All statuses</option><option value="UPCOMING">Upcoming</option><option value="RUNNING">Running</option><option value="ENDED">Ended</option><option value="CANCELLED">Cancelled</option></select></label><label>Event type<input value={filters.eventType} onChange={(e) => setFilter('eventType', e.target.value)}/></label><label>Location<input value={filters.location} onChange={(e) => setFilter('location', e.target.value)}/></label><label>Venue<input value={filters.venue} onChange={(e) => setFilter('venue', e.target.value)}/></label><label>City<input value={filters.city} onChange={(e) => setFilter('city', e.target.value)}/></label><label>From<input type="date" value={filters.startDate} onChange={(e) => setFilter('startDate', e.target.value)}/></label><label>To<input type="date" value={filters.endDate} onChange={(e) => setFilter('endDate', e.target.value)}/></label>{hasFilters && <button className="btn btn-outline btn-sm" onClick={clear}>Clear filters</button>}</div>{!data ? <div className="loading">Loading your events…</div> : data.events.length ? <div className="table-wrap"><table className="organizer-event-table"><thead><tr><th>EVENT TITLE</th><th>TYPE</th><th>DATE</th><th>START</th><th>END</th><th>LOCATION</th><th>CAPACITY</th><th>REGISTERED</th><th>AVAILABLE</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>{data.events.map((event) => { const eligible = event.derivedStatus === 'UPCOMING'; return <tr key={event.id}><td><div className="table-event-cell"><span className="table-event-thumb"><EventImage src={event.imageUrl} alt={`Cover for ${event.title}`} fallbackLabel={event.eventType || 'Event'}/></span><Link to={`/organizer/events/${event.id}`}>{event.title}</Link></div></td><td>{event.eventType || '—'}</td><td>{new Date(event.eventDate).toLocaleDateString()}</td><td>{new Date(event.eventDate).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</td><td>{event.endAt ? new Date(event.endAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '—'}</td><td>{event.venueName || event.location}{event.city ? `, ${event.city}` : ''}</td><td>{event.capacity}</td><td>{event.registrationCount}</td><td>{event.availableSeats}</td><td><span className={`event-review-badge ${event.derivedStatus?.toLowerCase()}`}>{event.derivedStatus?.toLowerCase()}</span></td><td><div className="event-actions"><Link className="btn btn-outline btn-sm" to={`/organizer/events/${event.id}`}>View</Link><Link className="btn btn-outline btn-sm" to={`/organizer/events/${event.id}/attendees`}>Participants</Link>{eligible && <><Link className="btn btn-outline btn-sm" to={`/organizer/events/edit/${event.id}`}>Edit</Link><button className="btn btn-outline btn-sm" onClick={() => setCancelEvent(event)}>Cancel</button>{event.registrationCount === 0 && <button className="btn btn-outline btn-sm" onClick={() => setDeleteEvent(event)}>Delete</button>}</>}</div></td></tr>; })}</tbody></table></div> : <div className="empty"><div className="empty-icon">✳</div><h3>{hasFilters ? 'No matching events.' : 'Your stage is ready.'}</h3><p>{hasFilters ? 'Try another search or clear the filters.' : 'Create an event and invite people to show up.'}</p>{!hasFilters&&<Link className="btn btn-dark" to="/organizer/events/create">Create your first event <ArrowRight size={16}/></Link>}</div>}{data?.pagination && <Pagination page={data.pagination.page} pages={Math.max(1, Math.ceil(data.pagination.total / data.pagination.limit))} total={data.pagination.total} limit={data.pagination.limit} onPage={setPage}/>}
    <ConfirmationModal
      open={Boolean(cancelEvent)}
      title="Cancel this event?"
      description={cancelEvent ? `${cancelEvent.title}. Registered participants will be notified and the event will be removed from public listings.` : ''}
      confirmLabel="Cancel event"
      danger
      busy={cancelling}
      onConfirm={remove}
      onCancel={() => setCancelEvent(null)}
    />
      <ConfirmationModal
        open={Boolean(deleteEvent)}
        title="Delete this event?"
        description={deleteEvent ? `${deleteEvent.title}. This event has no registrations and will be permanently removed.` : ''}
        confirmLabel="Delete event"
        danger
        busy={deleting}
        onConfirm={removeEmpty}
        onCancel={() => setDeleteEvent(null)}
      /></Shell>;
}

export function OrganizerHistory() {
  const { formatActivityTimestamp } = useTheme();
  const emptyFilters = { search: '', eventId: '', activityType: '', status: '', startDate: '', endDate: '' };
  const statusTones = {
    CREATED: 'info', PUBLISHED: 'success', UPDATED: 'info', CONFIRMED: 'success',
    CANCELLED: 'danger', SUCCESSFUL: 'success', FAILED: 'danger', ATTENDED: 'success',
    NOT_ATTENDED: 'warning', PENDING: 'warning', EXPIRED: 'neutral', DELETED: 'danger', SYSTEM: 'neutral',
  };
  const [filters, setFilters] = useState(emptyFilters);
  const [searchText, setSearchText] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [events, setEvents] = useState([]);
  const [selected, setSelected] = useState(null);

  const labelOf = (value) => String(value || '')
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (character) => character.toUpperCase());

  const eventCell = (row) => {
    if (row.eventId) return <Link to={`/organizer/events/${row.eventId}`}>{row.eventTitle || 'Event details'}</Link>;
    const eventScoped = Boolean(row.eventTitle || row.registrationId || row.orderId || row.paymentId || row.eventType || row.eventLocation || row.eventVenue);
    return <span className="muted-copy">{eventScoped ? '—' : 'System Activity'}</span>;
  };

  const statusBadge = (value) => {
    const status = String(value || 'SYSTEM').toUpperCase();
    const tone = statusTones[status] || 'neutral';
    return <span className={`status-badge status-${status.toLowerCase().replaceAll('_', '-')} status-${tone}`}>{labelOf(status)}</span>;
  };

  const detailRow = (label, value) => <div style={{ display: 'grid', gap: '4px' }}>
    <span className="muted-copy">{label}</span>
    <span style={{ overflowWrap: 'anywhere' }}>{value ?? '—'}</span>
  </div>;

  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((current) => (current.search === searchText ? current : { ...current, search: searchText }));
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchText]);

  // The event filter is best-effort: a failed lookup must not hide history.
  useEffect(() => {
    let active = true;
    organizerService.events({ limit: 100 })
      .then((list) => { if (active) setEvents(Array.isArray(list) ? list : []); })
      .catch(() => { if (active) setEvents([]); });
    return () => { active = false; };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const query = Object.fromEntries(Object.entries(filters).filter(([, value]) => value));
    try {
      const data = await organizerService.historyPage({ ...query, page, limit });
      setRows(Array.isArray(data.activities) ? data.activities : []);
      setPagination(data.pagination || { page: 1, limit, total: 0, totalPages: 0 });
    } catch (requestError) {
      setRows([]);
      setError(messageOf(requestError));
    } finally {
      setLoading(false);
    }
  }, [filters, page, limit]);

  useEffect(() => { load(); }, [load]);

  const setFilter = (key, value) => {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  };
  const clear = () => { setSearchText(''); setFilters(emptyFilters); setPage(1); };
  const hasFilters = Boolean(searchText) || Object.values(filters).some(Boolean);
  const activityOptions = useMemo(() => {
    const base = ['EVENT', 'REGISTRATION', 'ORDER', 'PAYMENT', 'ATTENDANCE', 'TICKET', 'FEEDBACK', 'SYSTEM'];
    const observed = rows.map((row) => row.activityType || row.action).filter(Boolean);
    return Array.from(new Set([...base, ...observed, filters.activityType])).sort((a, b) => a.localeCompare(b));
  }, [rows, filters.activityType]);
  const activityStatuses = [
    'CREATED', 'PUBLISHED', 'UPDATED', 'CONFIRMED', 'CANCELLED', 'SUCCESSFUL', 'FAILED',
    'ATTENDED', 'NOT_ATTENDED', 'PENDING', 'EXPIRED', 'DELETED', 'SYSTEM',
  ];
  const pages = Math.max(1, Number(pagination.totalPages) || 0, Math.ceil((Number(pagination.total) || 0) / (Number(pagination.limit) || limit)));
  const clampStyle = {
    display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: 2,
    overflow: 'hidden', maxWidth: '320px',
  };

  return <Shell>
    <Header
      eyebrow="A RECORD OF WHAT'S HAPPENED"
      title={<>Organizer <em>history.</em></>}
      action={<div className="inline-actions">
        <button type="button" className="btn btn-outline btn-sm" onClick={load} disabled={loading}>
          <RefreshCw size={15} className={loading ? 'spin' : ''}/> Refresh
        </button>
      </div>}
    />
    <div className="browse-filters organizer-filters">
      <label className="global-search"><Search size={17}/><input aria-label="Search history" placeholder="Search activity, event or actor" value={searchText} onChange={(event) => setSearchText(event.target.value)}/></label>
      <label>Event<select aria-label="Filter by event" value={filters.eventId} onChange={(event) => setFilter('eventId', event.target.value)}><option value="">All events</option>{events.map((event) => <option key={event.id} value={event.id}>{event.title}</option>)}</select></label>
      <label>Activity type<select aria-label="Filter by activity type" value={filters.activityType} onChange={(event) => setFilter('activityType', event.target.value)}><option value="">All activity types</option>{activityOptions.map((value) => <option key={value} value={value}>{labelOf(value)}</option>)}</select></label>
      <label>Status<select aria-label="Filter by status" value={filters.status} onChange={(event) => setFilter('status', event.target.value)}><option value="">All statuses</option>{activityStatuses.map((value) => <option key={value} value={value}>{labelOf(value)}</option>)}</select></label>
      <label>From<input type="date" aria-label="Activity from date" value={filters.startDate} onChange={(event) => setFilter('startDate', event.target.value)}/></label>
      <label>To<input type="date" aria-label="Activity to date" value={filters.endDate} onChange={(event) => setFilter('endDate', event.target.value)}/></label>
      {hasFilters && <button type="button" className="btn btn-outline btn-sm" onClick={clear}>Clear filters</button>}
    </div>
    {loading && !rows.length ? <div className="loading" role="status">Loading activity history…</div>
      : error ? <ErrorState message={error} onRetry={load}/>
      : rows.length ? <>
        <div className="table-wrap"><table>
          <thead><tr><th>ACTIVITY</th><th>EVENT</th><th>DETAILS</th><th>ACTOR</th><th>DATE &amp; TIME</th><th>STATUS</th><th>ACTIONS</th></tr></thead>
          <tbody>{rows.map((row, index) => {
            const activity = labelOf(row.activityType || row.action || 'Activity');
            return <tr key={row.id || row.activityId || `${row.createdAt || 'activity'}-${index}`}>
              <td><strong>{activity}</strong>{row.action && row.activityType && row.action !== row.activityType && <small className="muted-copy">{labelOf(row.action)}</small>}</td>
              <td>{eventCell(row)}</td>
              <td><span style={clampStyle} title={row.description || ''}>{row.description || <span className="muted-copy">No description</span>}</span></td>
              <td>{row.actorName || row.adminName || 'System'}{row.actorRole && <small className="muted-copy">{labelOf(row.actorRole)}</small>}</td>
              <td><time dateTime={row.createdAt}>{formatActivityTimestamp(row.createdAt)}</time></td>
              <td>{statusBadge(row.status || 'SYSTEM')}</td>
              <td><div className="inline-actions"><button type="button" className="btn btn-outline btn-sm" onClick={() => setSelected(row)}>Details</button></div></td>
            </tr>;
          })}</tbody>
        </table></div>
        <Pagination
          page={Number(pagination.page) || page}
          pages={pages}
          total={Number(pagination.total) || 0}
          limit={Number(pagination.limit) || limit}
          onPage={setPage}
          onLimit={(value) => { setLimit(value); setPage(1); }}
          pageSizes={[10, 20, 50]}
        />
      </> : <div className="empty">
        <h3>{hasFilters ? 'No matching activity.' : 'Your activity will appear here.'}</h3>
        <p>{hasFilters ? 'Try changing or clearing the filters.' : 'Event changes, registrations, and payments will be recorded here.'}</p>
      </div>}
    <Modal
      open={Boolean(selected)}
      onClose={() => setSelected(null)}
      title="Activity details"
      description={selected ? labelOf(selected.activityType || selected.action || 'Activity') : undefined}
    >
      {selected && <div style={{ display: 'grid', gap: '12px' }}>
        {detailRow('Activity type', labelOf(selected.activityType || selected.action || 'Activity'))}
        {detailRow('Event', eventCell(selected))}
        {detailRow('Description', <span style={{ whiteSpace: 'pre-wrap' }}>{selected.description || 'No description recorded.'}</span>)}
        {detailRow('Actor', `${selected.actorName || selected.adminName || 'System'}${selected.actorRole ? ` · ${labelOf(selected.actorRole)}` : ''}`)}
        {detailRow('Date & time', <time dateTime={selected.createdAt}>{formatActivityTimestamp(selected.createdAt)}</time>)}
        {detailRow('Status', statusBadge(selected.status || 'SYSTEM'))}
        {[['Registration ID', selected.registrationId], ['Order ID', selected.orderId], ['Payment ID', selected.paymentId]]
          .filter(([, value]) => value)
          .map(([label, value]) => <React.Fragment key={label}>{detailRow(label, value)}</React.Fragment>)}
      </div>}
    </Modal>
  </Shell>;
}

export function OrganizerFeedback() {
  const { formatDateTime: formatDate } = useTheme();
  const [rows, setRows] = useState([]), [msg, setMsg] = useState('');
  useEffect(() => { organizerService.feedback().then(setRows).catch((e) => setMsg(messageOf(e))); }, []);
  return <Shell><Header eyebrow="HEAR FROM YOUR COMMUNITY" title={<>Event <em>feedback.</em></>}/><Notice>{msg}</Notice>{rows.length ? <div className="table-wrap"><table><thead><tr><th>PARTICIPANT</th><th>EVENT</th><th>FEEDBACK</th><th>RATING</th><th>SUBMITTED</th></tr></thead><tbody>{rows.map((row) => <tr key={row.id}><td>{row.user.name}<small>{row.user.email}</small></td><td><Link to={`/organizer/events/${row.event.id}`}>{row.event.title}</Link></td><td>{row.content}</td><td>{row.rating ?? '—'}</td><td>{formatDate(row.createdAt)}</td></tr>)}</tbody></table></div> : <div className="empty"><h3>No feedback yet.</h3><p>Feedback submitted for your events will appear here.</p></div>}</Shell>;
}

export function Attendees() {
  const { formatDateTime: formatDate } = useTheme();
  const { id: routeId } = useParams();
  const [events, setEvents] = useState([]), [selectedId, setSelectedId] = useState(routeId || ''), [data, setData] = useState(null), [query, setQuery] = useState(''), [msg, setMsg] = useState(''), [loading, setLoading] = useState(false);
  useEffect(() => { organizerService.dashboard().then((result) => { setEvents(result.events); if (!selectedId && result.events[0]) setSelectedId(result.events[0].id); }).catch((e) => setMsg(messageOf(e))); }, []);
  useEffect(() => { if (!selectedId) return; setLoading(true); eventService.attendees(selectedId).then(setData).catch((e) => { setData(null); setMsg(messageOf(e)); }).finally(() => setLoading(false)); }, [selectedId]);
  const filtered = useMemo(() => (data?.registrations || []).filter((row) => `${row.participant.name} ${row.participant.email}`.toLowerCase().includes(query.toLowerCase())), [data, query]);
  return <Shell><Header eyebrow="THE PEOPLE SHOWING UP" title={<>Attendee <em>management.</em></>}/><Notice>{msg}</Notice><div className="attendee-toolbar"><label>Choose event<select value={selectedId} onChange={(e) => { setSelectedId(e.target.value); setQuery(''); setMsg(''); }}><option value="">Select an event</option>{events.map((event) => <option key={event.id} value={event.id}>{event.title}</option>)}</select></label><label className="attendee-search"><span>Search attendees</span><div><Search size={16}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name or email"/></div></label></div>{selectedId&&<div className="attendee-count"><CheckCircle2 size={17}/>{data?.count ?? 0} registered attendees</div>}{loading ? <div className="loading">Loading attendees…</div> : filtered.length ? <div className="table-wrap"><table><thead><tr><th>PARTICIPANT</th><th>EMAIL</th><th>REGISTERED</th><th>STATUS</th></tr></thead><tbody>{filtered.map((row) => <tr key={row.id}><td>{row.participant.name}</td><td>{row.participant.email}</td><td>{formatDate(row.registeredAt)}</td><td><span className="status status-live">{row.status}</span></td></tr>)}</tbody></table></div> : selectedId && data ? <div className="empty"><div className="empty-icon">✳</div><h3>{query ? 'No matching attendees.' : 'A little room for everyone.'}</h3><p>{query ? 'Try another name or email.' : 'Attendees will appear once they register.'}</p></div> : null}</Shell>;
}
