import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Search } from 'lucide-react';
import { eventService } from '../../services/eventService';
import { organizerService } from '../../services/organizerService';
import { Pagination } from '../../components/common/ui';
import { useTheme } from '../../context/ThemeContext';

export default function OrganizerParticipants() {
  const { formatDateTime: formatDate } = useTheme();
  const { id: routeId } = useParams();
  const [searchParams] = useSearchParams();
  const focusedRegistrationId = searchParams.get('registrationId') || '';
  const [events, setEvents] = useState([]);
  const [eventId, setEventId] = useState(routeId || '');
  const [data, setData] = useState(null);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    organizerService.events()
      .then((rows) => {
        setEvents(rows);
        if (!eventId && rows[0]) setEventId(rows[0].id);
      })
      .catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    if (routeId && routeId !== eventId) {
      setEventId(routeId);
      setPage(1);
    }
  }, [routeId, eventId]);

  async function load(nextPage = page, nextQuery = query) {
    if (!eventId) {
      setData(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      setData(await eventService.attendees(eventId, { q: nextQuery, page: nextPage, limit: 10, registrationId: focusedRegistrationId }));
    } catch (e) {
      setData(null);
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => load(page, query), 200);
    return () => clearTimeout(timer);
  }, [eventId, page, query, focusedRegistrationId]);

  useEffect(() => {
    if (!focusedRegistrationId || loading) return;
    document.getElementById(`registration-${focusedRegistrationId}`)?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  }, [focusedRegistrationId, loading, data]);

  const rows = data?.registrations || [];
  const pagination = data?.pagination;

  async function updateAttendance(row, attendance) {
    setError('');
    try {
      await organizerService.setAttendance(eventId, row.id, attendance);
      await load(page, query);
    } catch (e) {
      setError(e.message);
    }
  }

  return <main className="page-shell organizer-page"><section className="organizer-content">
    <div className="dash-head"><div><div className="eyebrow dark-eyebrow">REGISTRATION SNAPSHOTS AND ATTENDANCE</div><h1>Event <em>participants.</em></h1></div></div>
    {error && <div className="notice notice-error" role="alert">{error}</div>}
    <div className="attendee-toolbar">
      <label>Event<select value={eventId} onChange={(e) => { setEventId(e.target.value); setPage(1); }}><option value="">Choose an event</option>{events.map((event) => <option key={event.id} value={event.id}>{event.title}</option>)}</select></label>
      <label className="attendee-search"><span>Search participants</span><div><Search size={16}/><input value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} placeholder="Name, email, or organization"/></div></label>
    </div>
    {data && <div className="attendance-summary"><span><CheckCircle2 size={16}/> Total registered <strong>{data.count}</strong></span><span>Attended <strong>{data.attended}</strong></span><span>Not attended <strong>{data.notAttended}</strong></span></div>}
    {loading ? <div className="loading">Loading registrations…</div> : rows.length ? <div className="table-wrap"><table><thead><tr><th>PARTICIPANT DETAILS</th><th>EMAIL</th><th>MOBILE</th><th>ORGANIZATION</th><th>REGISTERED</th><th>REGISTRATION</th><th>ATTENDANCE</th></tr></thead><tbody>{rows.map((row) => <tr id={`registration-${row.id}`} className={focusedRegistrationId === row.id ? 'is-focused' : ''} key={row.id}><td><details><summary>{`${row.firstName || ''} ${row.lastName || ''}`.trim() || 'Registration'}</summary><div className="snapshot-detail"><b>Gender</b><span>{row.gender || '—'}</span><b>Designation/course</b><span>{row.designation || '—'}</span><b>Special requirements</b><span>{row.specialRequirements || '—'}</span></div></details></td><td>{row.emailSnapshot || '—'}</td><td>{row.mobile || '—'}</td><td>{row.organization || '—'}</td><td>{formatDate(row.registeredAt)}</td><td>{row.status}</td><td>{row.status === 'REGISTERED' ? <select aria-label="Attendance status" value={row.attendance || 'NOT_ATTENDED'} onChange={(e) => updateAttendance(row, e.target.value)}><option value="NOT_ATTENDED">Not attended</option><option value="ATTENDED">Attended</option></select> : '—'}</td></tr>)}</tbody></table></div> : <div className="empty"><h3>{query ? 'No matching participants.' : 'No participants yet.'}</h3><p>{query ? 'Try another search.' : 'Registrations for the selected event will appear here.'}</p></div>}
    {pagination && <Pagination page={pagination.page} pages={Math.max(1, Math.ceil(pagination.total / pagination.limit))} total={pagination.total} limit={pagination.limit} onPage={setPage}/>}
  </section></main>;
}
