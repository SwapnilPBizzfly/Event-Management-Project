import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Activity, Bell, CalendarDays, CheckCircle2, MapPin, Search, Ticket, X } from 'lucide-react';
import Footer from '../../components/common/Footer';
import EventCard from '../../components/common/EventCard';
import ProfileCard from '../../components/dashboard/ProfileCard';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../context/ToastContext';
import { api } from '../../services/api';
import { eventService } from '../../services/eventService';
import { registrationService } from '../../services/registrationService';
import { ConfirmationModal, Pagination } from '../../components/common/ui';

const format = (value) => new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const ended = (row) => new Date(row.event.endAt || row.event.eventDate) <= new Date();
function kind(row) {
  if (row.status === 'CANCELLED') return 'cancelled';
  if (row.event.status === 'CANCELLED') return 'event-cancelled';
  if (ended(row)) return row.attendance === 'ATTENDED' ? 'completed' : 'missed';
  return 'upcoming';
}

export default function ParticipantDashboard({ historyOnly = false, initialFilter = 'all' }) {
  const { user } = useAuth();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [rows, setRows] = useState([]);
  const [counts, setCounts] = useState({ myRegistrations: 0, completedEvents: 0, cancelledEvents: 0, missedEvents: 0 });
  const [recommendations, setRecommendations] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [query, setQuery] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const filter = historyOnly ? (params.get('filter') || initialFilter) : 'all';

  async function load(nextPage = page) {
    setLoading(true);
    try {
      const [registrationData, dashboard, inbox, browse] = await Promise.all([
        registrationService.minePage({ q: query, page: nextPage, limit: 10 }),
        api.get('/participant/dashboard'),
        api.get('/notifications').catch(() => null),
        eventService.list({ availableOnly: true, limit: 3 }).catch(() => ({ events: [] })),
      ]);
      setRows(registrationData.registrations);
      setPagination(registrationData.pagination);
      setCounts(dashboard.data.data.counts);
      setNotifications(inbox?.data.data.notifications.slice(0, 3) || []);
      setRecommendations(browse.events || []);
    } catch (error) { setMessage(error.message); }
    finally { setLoading(false); }
  }
  useEffect(() => {
    const timer = setTimeout(() => { load(page); }, 200);
    return () => clearTimeout(timer);
  }, [page, query]);

  async function cancel() {
    if (!cancelTarget) return;
    setMessage('');
    setCancelling(true);
    try {
      await registrationService.cancel(cancelTarget.id);
      toast('Registration cancelled and the seat released.');
      setCancelTarget(null);
      await load();
    } catch (error) { setMessage(error.message); }
    finally { setCancelling(false); }
  }

  const visible = useMemo(() => rows.filter((row) => {
    const status = kind(row);
    const matchesFilter = filter === 'all' || filter === status;
    const text = `${row.event.title} ${row.event.eventType || ''} ${row.event.venueName || ''} ${row.event.location || ''} ${row.event.city || ''}`.toLowerCase();
    return matchesFilter && text.includes(query.toLowerCase());
  }), [rows, filter, query]);
  const canCancel = (row) => row.status === 'REGISTERED' && row.event.status !== 'CANCELLED' && new Date(row.event.eventDate) > new Date() && new Date(row.event.eventDate).getTime() - Date.now() >= 86400000 && (!row.event.registrationDeadline || new Date(row.event.registrationDeadline) > new Date());
  const card = (title, count, icon, destination, note) => <Link className="stat-card" to={destination}><span>{icon}{title}</span><strong>{count}</strong><small>{note}</small></Link>;
  const attendanceCount = rows.filter((row) => row.status === 'REGISTERED' && row.attendance === 'ATTENDED').length;

  return <main className="page-shell participant-dashboard">
    <header className="dash-head"><div><div className="eyebrow dark-eyebrow">{historyOnly ? 'YOUR GATHERING HISTORY' : 'YOUR PLANS, ALL TOGETHER'}</div><h1>{historyOnly ? 'Registration history' : 'My Dashboard'}</h1>{!historyOnly && <p>Welcome back, {user?.name}.</p>}</div><Link className="btn btn-dark" to="/participant/events">Browse events <CalendarDays size={16}/></Link></header>
    {!historyOnly && <>
      <ProfileCard user={user}/>
      <div className="stat-grid participant-stats">
        {card('My registrations', counts.myRegistrations, <Ticket/>, '/participant/registrations?filter=upcoming', 'Upcoming events')}
        {card('Completed events', counts.completedEvents, <CheckCircle2/>, '/participant/completed', 'Events attended')}
        {card('Cancelled events', counts.cancelledEvents, <X/>, '/participant/cancelled', 'Registrations cancelled')}
        {card('Missed events', counts.missedEvents, <CalendarDays/>, '/participant/missed', 'Ended without attendance')}
      </div>
      <div className="participant-dashboard-grid">
        <section className="dashboard-panel"><div className="panel-heading"><div><span className="eyebrow dark-eyebrow">ATTENDANCE OVERVIEW</span><h2>Your event activity</h2></div><Activity size={18}/></div><div className="attendance-metrics"><span>Attended<strong>{attendanceCount}</strong></span><span>Upcoming<strong>{counts.myRegistrations}</strong></span><span>Missed<strong>{counts.missedEvents}</strong></span></div></section>
        <section className="dashboard-panel"><div className="panel-heading"><div><span className="eyebrow dark-eyebrow">YOUR INBOX</span><h2>Recent notifications</h2></div><Link to="/participant/notifications">View all <Bell size={14}/></Link></div>{notifications.length ? <div className="recent-list">{notifications.map((item) => <div className="recent-row" key={item.id}><span className="recent-avatar"><Bell size={16}/></span><div><strong>{item.title}</strong><small>{item.message}</small></div><span className={`status ${item.readAt ? '' : 'status-live'}`}>{item.readAt ? 'Read' : 'New'}</span></div>)}</div> : <p className="muted-copy">No notifications yet.</p>}</section>
      </div>
      <section className="participant-upcoming"><div className="section-heading"><div><div className="eyebrow dark-eyebrow">COMING UP</div><h2>Your next <em>gatherings.</em></h2></div><Link className="text-link" to="/participant/registrations?filter=upcoming">All registrations <CalendarDays size={14}/></Link></div>{rows.filter((row) => kind(row) === 'upcoming').length ? <div className="upcoming-list">{rows.filter((row) => kind(row) === 'upcoming').slice(0, 3).map((row) => <article key={row.id}><div className="reg-date"><strong>{new Date(row.event.eventDate).toLocaleDateString(undefined, { day: '2-digit' })}</strong><span>{new Date(row.event.eventDate).toLocaleDateString(undefined, { month: 'short' }).toUpperCase()}</span></div><div><h3>{row.event.title}</h3><p><CalendarDays size={14}/>{format(row.event.eventDate)} <MapPin size={14}/>{row.event.venueName || row.event.location}</p></div><Link className="btn btn-outline btn-sm" to={`/participant/events/${row.event.id}`}>Details</Link></article>)}</div> : <p className="muted-copy">No upcoming registrations yet. Find something worth showing up for.</p>}</section>
      <section className="participant-recommendations"><div className="dash-subhead"><h2>Events you might like</h2><Link to="/participant/events">Browse all <CalendarDays size={14}/></Link></div>{recommendations.length ? <div className="event-grid">{recommendations.map((event) => <EventCard key={event.id} event={event}/>)}</div> : <div className="empty"><h3>No open events right now.</h3><p>Check back soon for new Eventora events.</p></div>}</section>
    </>}
    {historyOnly && <div className="participant-filter-tabs">{[['all', 'All registrations'], ['upcoming', 'Upcoming'], ['completed', 'Completed'], ['cancelled', 'Cancelled'], ['missed', 'Missed'], ['event-cancelled', 'Event cancelled']].map(([value, label]) => <button key={value} className={filter === value ? 'active' : ''} onClick={() => { setParams({ filter: value }); setPage(1); }}>{label}</button>)}</div>}
    {message && <div className="notice" role="alert">{message}</div>}
    <div className="dash-subhead"><h2>{historyOnly ? 'Registration history' : 'Recent registrations'}</h2><Link to="/participant/profile">Profile <span aria-hidden>→</span></Link></div>
    <label className="manage-toolbar participant-search"><Search size={17}/><input aria-label="Search registrations" placeholder="Search events, venue, or city" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }}/></label>
    {loading ? <div className="loading">Loading registrations…</div> : visible.length ? <div className="reg-list">{visible.map((row) => { const status = kind(row); const labels = { upcoming: 'Registered', completed: 'Attended', missed: 'Missed', cancelled: 'Cancelled', 'event-cancelled': 'Event cancelled' }; return <article className="reg-row" key={row.id}><div className="reg-date"><strong>{new Date(row.event.eventDate).toLocaleDateString(undefined, { day: '2-digit' })}</strong><span>{new Date(row.event.eventDate).toLocaleDateString(undefined, { month: 'short' }).toUpperCase()}</span></div><div className="reg-info"><h3>{row.event.title}</h3><span><CalendarDays size={14}/>{format(row.event.eventDate)}</span><span>{row.event.venueName || row.event.location}{row.event.city ? ` · ${row.event.city}` : ''}</span><small>Registered {format(row.registeredAt)} · {row.firstName} {row.lastName} · {row.emailSnapshot}</small></div><span className={`status ${status === 'upcoming' ? 'status-live' : status === 'cancelled' ? 'status-cancel' : ''}`}>{labels[status]}</span><Link className="btn btn-outline btn-sm" to={`/participant/events/${row.event.id}`}>Details</Link>{canCancel(row) && <button className="btn btn-outline btn-sm" onClick={() => setCancelTarget(row)}>Cancel</button>}</article>; })}</div> : <div className="empty"><h3>{query ? 'No matching registrations.' : 'Nothing in this view yet.'}</h3><p>{query ? 'Try another search.' : 'Browse events to find your next gathering.'}</p><Link className="btn btn-dark" to="/participant/events">Browse events</Link></div>}
    {pagination && <Pagination page={pagination.page} pages={Math.max(1, Math.ceil(pagination.total / pagination.limit))} total={pagination.total} limit={pagination.limit} onPage={setPage}/>}
    <ConfirmationModal
      open={Boolean(cancelTarget)}
      title="Cancel this registration?"
      description={cancelTarget ? `${cancelTarget.event.title} · ${format(cancelTarget.event.eventDate)}. Your seat will be released to other attendees.` : ''}
      confirmLabel="Cancel registration"
      danger
      busy={cancelling}
      onConfirm={cancel}
      onCancel={() => setCancelTarget(null)}
    />
    <Footer/>
  </main>;
}
