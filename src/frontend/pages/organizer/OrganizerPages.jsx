import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Sidebar from '../../components/common/Sidebar';
import { ArrowRight, CalendarDays, CheckCircle2, Plus, Search, Ticket, Trash2, Users } from 'lucide-react';
import { eventService } from '../../services/eventService';
import { organizerService } from '../../services/organizerService';
import { useToast } from '../../context/ToastContext';

const formatDate = (value) => new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const messageOf = (value) => typeof value === 'string' ? value : value?.message || 'Please try again.';

function Shell({children}) { return <main className="page-shell organizer-page"><div className="organizer-layout"><Sidebar/><div className="organizer-content">{children}</div></div><footer className="organizer-footer"><span>For the love of getting together.</span><span>Gather events</span></footer></main>; }
function Header({eyebrow, title, action}) { return <div className="dash-head"><div><div className="eyebrow dark-eyebrow">{eyebrow}</div><h1>{title}</h1></div>{action}</div>; }
function Notice({children}) { return children ? <div className="notice" role="status">{children}</div> : null; }

export function Organizer() {
  const [data, setData] = useState(null), [msg, setMsg] = useState('');
  useEffect(() => { organizerService.dashboard().then(setData).catch((e) => setMsg(messageOf(e))); }, []);
  return <Shell><Header eyebrow="YOUR EVENTS, AT A GLANCE" title={<>Organizer <em>studio.</em></>} action={<Link className="btn btn-dark" to="/organizer/events/create"><Plus size={17}/> Create event</Link>}/><Notice>{msg}</Notice>{data && <>
    <div className="stat-grid organizer-stats">
      <div className="stat-card"><span><CalendarDays/> TOTAL EVENTS</span><strong>{data.totalEvents}</strong><small>Events you manage</small></div>
      <div className="stat-card"><span><CalendarDays/> UPCOMING</span><strong>{data.upcomingEvents}</strong><small>Still to come</small></div>
      <div className="stat-card"><span><Users/> REGISTRATIONS</span><strong>{data.totalRegistrations}</strong><small>Active attendee spots</small></div>
      <div className="stat-card"><span><Ticket/> AVAILABLE SEATS</span><strong>{data.totalAvailableSeats}</strong><small>Across upcoming events</small></div>
    </div>
    <section className="dashboard-panel"><div className="panel-heading"><div><span className="eyebrow dark-eyebrow">REGISTRATION OVERVIEW</span><h2>How events are filling</h2></div><Link to="/organizer/events">Manage all <ArrowRight size={14}/></Link></div>
      {data.events.filter((e) => new Date(e.eventDate) > new Date()).length ? data.events.filter((e) => new Date(e.eventDate) > new Date()).slice(0, 5).map((event) => <div className="overview-row" key={event.id}><div className="overview-title"><strong>{event.title}</strong><span>{event.registrationCount} / {event.capacity} registered</span></div><div className="progress-track"><span style={{ width: `${Math.min(100, Math.round(event.registrationCount / event.capacity * 100))}%` }}/></div></div>) : <p className="muted-copy">Create an event to see its registration progress here.</p>}
    </section>
    <section className="dashboard-panel recent-panel"><div className="panel-heading"><div><span className="eyebrow dark-eyebrow">LATEST ACTIVITY</span><h2>Recent registrations</h2></div><Link to="/organizer/attendees">Attendees <ArrowRight size={14}/></Link></div>
      {data.recentRegistrations.length ? <div className="recent-list">{data.recentRegistrations.slice(0, 6).map((row) => <div className="recent-row" key={row.id}><span className="recent-avatar">{row.participant.name[0]?.toUpperCase()}</span><div><strong>{row.participant.name}</strong><small>{row.event.title} · {formatDate(row.registeredAt)}</small></div><span className={`status ${row.status === 'REGISTERED' ? 'status-live' : 'status-cancel'}`}>{row.status === 'REGISTERED' ? 'Registered' : 'Cancelled'}</span></div>)}</div> : <p className="muted-copy">New registrations will appear here.</p>}
    </section>
  </>}</Shell>;
}

export function ManageEvents() {
  const [data, setData] = useState(null), [query, setQuery] = useState(''), [msg, setMsg] = useState('');
  const notify = useToast();
  async function load() { try { setData(await organizerService.dashboard()); } catch (e) { setMsg(messageOf(e)); } }
  useEffect(() => { load(); }, []);
  async function remove(event) { if (!window.confirm(`Delete “${event.title}”? This cannot be undone.`)) return; setMsg(''); try { await eventService.remove(event.id); notify('Event deleted successfully.'); await load(); } catch (e) { setMsg(messageOf(e)); } }
  const events = data?.events.filter((event) => event.title.toLowerCase().includes(query.toLowerCase())) || [];
  return <Shell><Header eyebrow="YOUR EVENT LIBRARY" title={<>Manage <em>events.</em></>} action={<Link className="btn btn-dark" to="/organizer/events/create"><Plus size={17}/> New event</Link>}/><Notice>{msg}</Notice><div className="manage-toolbar"><Search size={17}/><input aria-label="Search events" placeholder="Search your events…" value={query} onChange={(e) => setQuery(e.target.value)}/></div>{!data ? <div className="loading">Loading your events…</div> : events.length ? <div className="manage-list">{events.map((event) => <article className="manage-row" key={event.id}><div><h3>{event.title}</h3><span><CalendarDays size={14}/>{formatDate(event.eventDate)} · {event.location}</span></div><span className="status status-live">{event.registrationCount}/{event.capacity} registered</span><Link className="btn btn-outline btn-sm" to={`/organizer/events/${event.id}/attendees`}>Attendees</Link><Link className="btn btn-outline btn-sm" to={`/organizer/events/edit/${event.id}`}>Edit</Link><button className="btn btn-outline btn-sm delete-button" onClick={() => remove(event)} aria-label={`Delete ${event.title}`}><Trash2 size={15}/></button></article>)}</div> : <div className="empty"><div className="empty-icon">✳</div><h3>{query ? 'No matching events.' : 'Your stage is ready.'}</h3><p>{query ? 'Try another event name.' : 'Create an event and invite people to show up.'}</p>{!query&&<Link className="btn btn-dark" to="/organizer/events/create">Create your first event <ArrowRight size={16}/></Link>}</div>}</Shell>;
}

export function Attendees() {
  const { id: routeId } = useParams();
  const [events, setEvents] = useState([]), [selectedId, setSelectedId] = useState(routeId || ''), [data, setData] = useState(null), [query, setQuery] = useState(''), [msg, setMsg] = useState(''), [loading, setLoading] = useState(false);
  useEffect(() => { organizerService.dashboard().then((result) => { setEvents(result.events); if (!selectedId && result.events[0]) setSelectedId(result.events[0].id); }).catch((e) => setMsg(messageOf(e))); }, []);
  useEffect(() => { if (!selectedId) return; setLoading(true); eventService.attendees(selectedId).then(setData).catch((e) => { setData(null); setMsg(messageOf(e)); }).finally(() => setLoading(false)); }, [selectedId]);
  const filtered = useMemo(() => (data?.registrations || []).filter((row) => `${row.participant.name} ${row.participant.email}`.toLowerCase().includes(query.toLowerCase())), [data, query]);
  return <Shell><Header eyebrow="THE PEOPLE SHOWING UP" title={<>Attendee <em>management.</em></>}/><Notice>{msg}</Notice><div className="attendee-toolbar"><label>Choose event<select value={selectedId} onChange={(e) => { setSelectedId(e.target.value); setQuery(''); setMsg(''); }}><option value="">Select an event</option>{events.map((event) => <option key={event.id} value={event.id}>{event.title}</option>)}</select></label><label className="attendee-search"><span>Search attendees</span><div><Search size={16}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name or email"/></div></label></div>{selectedId&&<div className="attendee-count"><CheckCircle2 size={17}/>{data?.count ?? 0} registered attendees</div>}{loading ? <div className="loading">Loading attendees…</div> : filtered.length ? <div className="table-wrap"><table><thead><tr><th>PARTICIPANT</th><th>EMAIL</th><th>REGISTERED</th><th>STATUS</th></tr></thead><tbody>{filtered.map((row) => <tr key={row.id}><td>{row.participant.name}</td><td>{row.participant.email}</td><td>{formatDate(row.registeredAt)}</td><td><span className="status status-live">{row.status}</span></td></tr>)}</tbody></table></div> : selectedId && data ? <div className="empty"><div className="empty-icon">✳</div><h3>{query ? 'No matching attendees.' : 'A little room for everyone.'}</h3><p>{query ? 'Try another name or email.' : 'Attendees will appear once they register.'}</p></div> : null}</Shell>;
}
