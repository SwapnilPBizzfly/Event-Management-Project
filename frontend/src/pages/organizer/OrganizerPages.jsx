import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowRight, CalendarDays, CheckCircle2, Plus, Search, Ticket, Trash2, Users } from 'lucide-react';
import { eventService } from '../../services/eventService';
import { organizerService } from '../../services/organizerService';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../hooks/useAuth';
import ProfileCard from '../../components/dashboard/ProfileCard';
import { AnalyticsPanels } from '../../components/dashboard/AnalyticsCharts';
import { ConfirmationModal, Pagination } from '../../components/common/ui';
import { api } from '../../services/api';

const formatDate = (value) => new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const messageOf = (value) => typeof value === 'string' ? value : value?.message || 'Please try again.';

function Shell({children}) { return <div className="organizer-page organizer-content">{children}<footer className="organizer-footer"><span>For the love of getting together.</span><span>Eventora events</span></footer></div>; }
function Header({eyebrow, title, action}) { return <div className="dash-head"><div><div className="eyebrow dark-eyebrow">{eyebrow}</div><h1>{title}</h1></div>{action}</div>; }
function Notice({children}) { return children ? <div className="notice" role="status">{children}</div> : null; }

export function Organizer() {
  const { user } = useAuth();
  const [data, setData] = useState(null), [notifications, setNotifications] = useState([]), [msg, setMsg] = useState('');
  useEffect(() => {
    organizerService.dashboard().then(setData).catch((e) => setMsg(messageOf(e)));
    api.get('/notifications').then((response) => setNotifications(response.data.data.notifications.slice(0, 4))).catch(() => {});
  }, []);
  return <Shell><Header eyebrow="YOUR EVENTS, AT A GLANCE" title="My Dashboard" action={<Link className="btn btn-dark" to="/organizer/events/create"><Plus size={17}/> Create event</Link>}/><p className="dashboard-welcome">Welcome back, {user?.name}.</p><ProfileCard user={user} compact/><Notice>{msg}</Notice>{data && <>
    <div className="stat-grid organizer-stats">
      <Link className="stat-card" to="/organizer/events"><span><CalendarDays/> TOTAL EVENTS</span><strong>{data.totalEvents}</strong><small>Events you manage</small></Link>
      <Link className="stat-card" to="/organizer/events?status=UPCOMING"><span><CalendarDays/> UPCOMING</span><strong>{data.upcomingEvents}</strong><small>Still to come</small></Link>
      <Link className="stat-card" to="/organizer/events?status=RUNNING"><span><Users/> RUNNING</span><strong>{data.runningEvents}</strong><small>Happening now</small></Link>
      <Link className="stat-card" to="/organizer/events?status=ENDED"><span><Ticket/> ENDED</span><strong>{data.endedEvents}</strong><small>Scheduled end passed</small></Link>
      <Link className="stat-card" to="/organizer/feedback"><span><Ticket/> FEEDBACK</span><strong>{data.feedbackCount}</strong><small>Submissions received</small></Link>
      <Link className="stat-card" to="/organizer/history"><span><CalendarDays/> RECENT ACTIVITY</span><strong>{data.activityCount}</strong><small>{data.activities[0]?.action?.replaceAll('_', ' ') || 'No activity yet'} · View history</small></Link>
    </div>
    <AnalyticsPanels analytics={data.analytics}/>
    <section className="dashboard-panel"><div className="panel-heading"><div><span className="eyebrow dark-eyebrow">REGISTRATION OVERVIEW</span><h2>How events are filling</h2></div><Link to="/organizer/events">Manage all <ArrowRight size={14}/></Link></div>
      {data.events.filter((e) => new Date(e.eventDate) > new Date()).length ? data.events.filter((e) => new Date(e.eventDate) > new Date()).slice(0, 5).map((event) => <div className="overview-row" key={event.id}><div className="overview-title"><strong>{event.title}</strong><span>{event.registrationCount} / {event.capacity} registered</span></div><div className="progress-track"><span style={{ width: `${Math.min(100, Math.round(event.registrationCount / event.capacity * 100))}%` }}/></div></div>) : <p className="muted-copy">Create an event to see its registration progress here.</p>}
    </section>
    <section className="dashboard-panel recent-panel"><div className="panel-heading"><div><span className="eyebrow dark-eyebrow">LATEST ACTIVITY</span><h2>Recent registrations</h2></div><Link to="/organizer/attendees">Attendees <ArrowRight size={14}/></Link></div>
      {data.recentRegistrations.length ? <div className="recent-list">{data.recentRegistrations.slice(0, 6).map((row) => <div className="recent-row" key={row.id}><span className="recent-avatar">{row.participant.name[0]?.toUpperCase()}</span><div><strong>{row.participant.name}</strong><small>{row.event.title} · {formatDate(row.registeredAt)}</small></div><span className={`status ${row.status === 'REGISTERED' ? 'status-live' : 'status-cancel'}`}>{row.status === 'REGISTERED' ? 'Registered' : 'Cancelled'}</span></div>)}</div> : <p className="muted-copy">New registrations will appear here.</p>}
    </section>
    <section className="dashboard-panel recent-panel"><div className="panel-heading"><div><span className="eyebrow dark-eyebrow">ORGANIZER ACTIVITY</span><h2>Recent changes</h2></div><Link to="/organizer/history">Full history <ArrowRight size={14}/></Link></div>
      {data.activities.length ? <div className="recent-list">{data.activities.slice(0, 5).map((row) => <div className="recent-row" key={row.id}><span className="recent-avatar"><CalendarDays size={15}/></span><div><strong>{row.action.replaceAll('_', ' ')}</strong><small>{row.description} · {formatDate(row.createdAt)}</small></div></div>)}</div> : <p className="muted-copy">Event updates and organizer activity will appear here.</p>}
    </section>
    <section className="dashboard-panel recent-panel"><div className="panel-heading"><div><span className="eyebrow dark-eyebrow">YOUR EVENTORA INBOX</span><h2>Recent notifications</h2></div><Link to="/organizer/notifications">View all <ArrowRight size={14}/></Link></div>
      {notifications.length ? <div className="recent-list">{notifications.map((item) => <Link className="recent-row dashboard-notification-link" key={item.id} to={item.eventId ? `/organizer/events/${item.eventId}` : '/organizer/notifications'}><span className="recent-avatar">{item.readAt ? <CheckCircle2 size={15}/> : '!'}</span><div><strong>{item.title}</strong><small>{item.message} · {formatDate(item.createdAt)}</small></div></Link>)}</div> : <p className="muted-copy">New event and registration updates will appear here.</p>}
    </section>
  </>}</Shell>;
}

export function ManageEvents() {
  const [searchParams] = useSearchParams();
  const [data, setData] = useState(null), [filters, setFilters] = useState({ q: '', status: searchParams.get('status') || '', eventType: searchParams.get('eventType') || '', location: '', venue: '', city: '', startDate: '', endDate: '' }), [msg, setMsg] = useState('');
  const [page, setPage] = useState(1);
  const [cancelEvent, setCancelEvent] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const notify = useToast();
  async function load(values = filters, nextPage = page) {
    try {
      const query = { ...Object.fromEntries(Object.entries(values).filter(([, value]) => value)), page: nextPage, limit: 10 };
      setData(await organizerService.eventsPage(query));
    } catch (e) { setMsg(messageOf(e)); }
  }
  useEffect(() => { const timer = setTimeout(() => load(filters, page), 200); return () => clearTimeout(timer); }, [filters, page]);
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
  const clear = () => { setFilters({ q: '', status: '', eventType: '', location: '', venue: '', city: '', startDate: '', endDate: '' }); setPage(1); };
  const hasFilters = Object.values(filters).some(Boolean);
  return <Shell><Header eyebrow="YOUR EVENT LIBRARY" title={<>Manage <em>events.</em></>} action={<Link className="btn btn-dark" to="/organizer/events/create"><Plus size={17}/> New event</Link>}/><Notice>{msg}</Notice><div className="browse-filters organizer-filters"><label className="global-search"><Search size={17}/><input aria-label="Search events" placeholder="Search event title" value={filters.q} onChange={(e) => setFilter('q', e.target.value)}/></label><label>Status<select aria-label="Filter event status" value={filters.status} onChange={(e) => setFilter('status', e.target.value)}><option value="">All statuses</option><option value="UPCOMING">Upcoming</option><option value="RUNNING">Running</option><option value="ENDED">Ended</option><option value="CANCELLED">Cancelled</option></select></label><label>Event type<input value={filters.eventType} onChange={(e) => setFilter('eventType', e.target.value)}/></label><label>Location<input value={filters.location} onChange={(e) => setFilter('location', e.target.value)}/></label><label>Venue<input value={filters.venue} onChange={(e) => setFilter('venue', e.target.value)}/></label><label>City<input value={filters.city} onChange={(e) => setFilter('city', e.target.value)}/></label><label>From<input type="date" value={filters.startDate} onChange={(e) => setFilter('startDate', e.target.value)}/></label><label>To<input type="date" value={filters.endDate} onChange={(e) => setFilter('endDate', e.target.value)}/></label>{hasFilters && <button className="btn btn-outline btn-sm" onClick={clear}>Clear filters</button>}</div>{!data ? <div className="loading">Loading your events…</div> : data.events.length ? <div className="table-wrap"><table className="organizer-event-table"><thead><tr><th>EVENT TITLE</th><th>TYPE</th><th>DATE</th><th>START</th><th>END</th><th>LOCATION</th><th>CAPACITY</th><th>REGISTERED</th><th>AVAILABLE</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>{data.events.map((event) => { const eligible = event.derivedStatus === 'UPCOMING'; return <tr key={event.id}><td><Link to={`/organizer/events/${event.id}`}>{event.title}</Link></td><td>{event.eventType || '—'}</td><td>{new Date(event.eventDate).toLocaleDateString()}</td><td>{new Date(event.eventDate).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</td><td>{event.endAt ? new Date(event.endAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '—'}</td><td>{event.venueName || event.location}{event.city ? `, ${event.city}` : ''}</td><td>{event.capacity}</td><td>{event.registrationCount}</td><td>{event.availableSeats}</td><td><span className={`event-review-badge ${event.derivedStatus?.toLowerCase()}`}>{event.derivedStatus?.toLowerCase()}</span></td><td><div className="event-actions"><Link className="btn btn-outline btn-sm" to={`/organizer/events/${event.id}`}>View</Link><Link className="btn btn-outline btn-sm" to={`/organizer/events/${event.id}/attendees`}>Participants</Link>{eligible && <><Link className="btn btn-outline btn-sm" to={`/organizer/events/edit/${event.id}`}>Edit</Link><button className="btn btn-outline btn-sm" onClick={() => setCancelEvent(event)}>Cancel</button></>}</div></td></tr>; })}</tbody></table></div> : <div className="empty"><div className="empty-icon">✳</div><h3>{hasFilters ? 'No matching events.' : 'Your stage is ready.'}</h3><p>{hasFilters ? 'Try another search or clear the filters.' : 'Create an event and invite people to show up.'}</p>{!hasFilters&&<Link className="btn btn-dark" to="/organizer/events/create">Create your first event <ArrowRight size={16}/></Link>}</div>}{data?.pagination && <Pagination page={data.pagination.page} pages={Math.max(1, Math.ceil(data.pagination.total / data.pagination.limit))} total={data.pagination.total} limit={data.pagination.limit} onPage={setPage}/>}
    <ConfirmationModal
      open={Boolean(cancelEvent)}
      title="Cancel this event?"
      description={cancelEvent ? `${cancelEvent.title}. Registered participants will be notified and the event will be removed from public listings.` : ''}
      confirmLabel="Cancel event"
      danger
      busy={cancelling}
      onConfirm={remove}
      onCancel={() => setCancelEvent(null)}
    /></Shell>;
}

export function OrganizerHistory() {
  const [rows, setRows] = useState([]), [filters, setFilters] = useState({ q: '', startDate: '', endDate: '', eventType: '', location: '', venue: '', status: '' }), [msg, setMsg] = useState('');
  const [page, setPage] = useState(1), [pagination, setPagination] = useState(null);
  useEffect(() => {
    const timer = setTimeout(() => {
      organizerService.historyPage({ ...filters, page, limit: 10 })
        .then((data) => { setRows(data.activities); setPagination(data.pagination); })
        .catch((e) => setMsg(messageOf(e)));
    }, 200);
    return () => clearTimeout(timer);
  }, [filters, page]);
  const set = (key) => (e) => { setFilters((current) => ({ ...current, [key]: e.target.value })); setPage(1); };
  const visible = rows;
  const hasFilters = Object.values(filters).some(Boolean);
  return <Shell><Header eyebrow="A RECORD OF WHAT'S HAPPENED" title={<>Organizer <em>history.</em></>}/><Notice>{msg}</Notice><div className="browse-filters organizer-filters"><label className="global-search"><Search size={17}/><input aria-label="Search history" placeholder="Search activity or event" value={filters.q} onChange={set('q')}/></label><label>From<input type="date" value={filters.startDate} onChange={set('startDate')}/></label><label>To<input type="date" value={filters.endDate} onChange={set('endDate')}/></label><label>Event type<input value={filters.eventType} onChange={set('eventType')}/></label><label>Location<input value={filters.location} onChange={set('location')}/></label><label>Venue<input value={filters.venue} onChange={set('venue')}/></label><label>Event status<select value={filters.status} onChange={set('status')}><option value="">All statuses</option><option value="UPCOMING">Upcoming</option><option value="RUNNING">Running</option><option value="ENDED">Ended</option><option value="CANCELLED">Cancelled</option></select></label>{hasFilters && <button className="btn btn-outline btn-sm" onClick={() => { setFilters({ q: '', startDate: '', endDate: '', eventType: '', location: '', venue: '', status: '' }); setPage(1); }}>Clear filters</button>}</div>{visible.length ? <div className="table-wrap"><table><thead><tr><th>ACTIVITY</th><th>EVENT</th><th>DETAILS</th><th>DATE</th><th>STATUS</th></tr></thead><tbody>{visible.map((row) => <tr key={row.id}><td>{row.action.replaceAll('_', ' ')}</td><td>{row.eventId ? <Link to={`/organizer/events/${row.eventId}`}>{row.eventTitle}</Link> : '—'}</td><td>{row.description}</td><td>{formatDate(row.createdAt)}</td><td>{row.eventStatus || '—'}</td></tr>)}</tbody></table></div> : <div className="empty"><h3>{hasFilters ? 'No matching activity.' : 'Your activity will appear here.'}</h3><p>{hasFilters ? 'Try changing or clearing the filters.' : 'Event creation, edits, cancellations, and ended events are recorded here.'}</p></div>}{pagination && <Pagination page={pagination.page} pages={Math.max(1, Math.ceil(pagination.total / pagination.limit))} total={pagination.total} limit={pagination.limit} onPage={setPage}/>}</Shell>;
}

export function OrganizerFeedback() {
  const [rows, setRows] = useState([]), [msg, setMsg] = useState('');
  useEffect(() => { organizerService.feedback().then(setRows).catch((e) => setMsg(messageOf(e))); }, []);
  return <Shell><Header eyebrow="HEAR FROM YOUR COMMUNITY" title={<>Event <em>feedback.</em></>}/><Notice>{msg}</Notice>{rows.length ? <div className="table-wrap"><table><thead><tr><th>PARTICIPANT</th><th>EVENT</th><th>FEEDBACK</th><th>RATING</th><th>SUBMITTED</th></tr></thead><tbody>{rows.map((row) => <tr key={row.id}><td>{row.user.name}<small>{row.user.email}</small></td><td><Link to={`/organizer/events/${row.event.id}`}>{row.event.title}</Link></td><td>{row.content}</td><td>{row.rating ?? '—'}</td><td>{formatDate(row.createdAt)}</td></tr>)}</tbody></table></div> : <div className="empty"><h3>No feedback yet.</h3><p>Feedback submitted for your events will appear here.</p></div>}</Shell>;
}

export function Attendees() {
  const { id: routeId } = useParams();
  const [events, setEvents] = useState([]), [selectedId, setSelectedId] = useState(routeId || ''), [data, setData] = useState(null), [query, setQuery] = useState(''), [msg, setMsg] = useState(''), [loading, setLoading] = useState(false);
  useEffect(() => { organizerService.dashboard().then((result) => { setEvents(result.events); if (!selectedId && result.events[0]) setSelectedId(result.events[0].id); }).catch((e) => setMsg(messageOf(e))); }, []);
  useEffect(() => { if (!selectedId) return; setLoading(true); eventService.attendees(selectedId).then(setData).catch((e) => { setData(null); setMsg(messageOf(e)); }).finally(() => setLoading(false)); }, [selectedId]);
  const filtered = useMemo(() => (data?.registrations || []).filter((row) => `${row.participant.name} ${row.participant.email}`.toLowerCase().includes(query.toLowerCase())), [data, query]);
  return <Shell><Header eyebrow="THE PEOPLE SHOWING UP" title={<>Attendee <em>management.</em></>}/><Notice>{msg}</Notice><div className="attendee-toolbar"><label>Choose event<select value={selectedId} onChange={(e) => { setSelectedId(e.target.value); setQuery(''); setMsg(''); }}><option value="">Select an event</option>{events.map((event) => <option key={event.id} value={event.id}>{event.title}</option>)}</select></label><label className="attendee-search"><span>Search attendees</span><div><Search size={16}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name or email"/></div></label></div>{selectedId&&<div className="attendee-count"><CheckCircle2 size={17}/>{data?.count ?? 0} registered attendees</div>}{loading ? <div className="loading">Loading attendees…</div> : filtered.length ? <div className="table-wrap"><table><thead><tr><th>PARTICIPANT</th><th>EMAIL</th><th>REGISTERED</th><th>STATUS</th></tr></thead><tbody>{filtered.map((row) => <tr key={row.id}><td>{row.participant.name}</td><td>{row.participant.email}</td><td>{formatDate(row.registeredAt)}</td><td><span className="status status-live">{row.status}</span></td></tr>)}</tbody></table></div> : selectedId && data ? <div className="empty"><div className="empty-icon">✳</div><h3>{query ? 'No matching attendees.' : 'A little room for everyone.'}</h3><p>{query ? 'Try another name or email.' : 'Attendees will appear once they register.'}</p></div> : null}</Shell>;
}
