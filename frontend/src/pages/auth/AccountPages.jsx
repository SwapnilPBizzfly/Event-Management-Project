import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { registrationService } from '../../services/registrationService';
import { Empty } from './PlatformPages';

const showDate = (value) => new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function AccountSettings() {
  const [profile, setProfile] = useState({ name: '', email: '', mobile: '' });
  const [theme, setTheme] = useState('light');
  const [message, setMessage] = useState('');
  useEffect(() => { Promise.all([api.get('/profile'), api.get('/settings/preferences')]).then(([p, s]) => { setProfile(p.data.data.user); setTheme(s.data.data.theme); document.documentElement.dataset.theme = s.data.data.theme; }).catch((e) => setMessage(e.message)); }, []);
  async function saveProfile(e) { e.preventDefault(); setMessage(''); try { const r = await api.put('/profile', profile); setProfile(r.data.data.user); setMessage('Profile saved.'); } catch (e) { setMessage(e.message); } }
  async function saveTheme(value) { setTheme(value); document.documentElement.dataset.theme = value; try { await api.put('/settings/preferences', { theme: value }); setMessage('Appearance preference saved.'); } catch (e) { setMessage(e.message); } }
  return <main className="page-shell"><div className="page-head"><div className="eyebrow dark-eyebrow">ACCOUNT PREFERENCES</div><h1>Profile & <em>settings.</em></h1><p>Update your contact details and choose an appearance.</p></div><form className="event-form account-settings" onSubmit={saveProfile}><label>Name<input required minLength="2" maxLength="100" value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })}/></label><label>Email address<input type="email" value={profile.email} disabled/></label><label>Mobile number<input value={profile.mobile || ''} maxLength="30" onChange={(e) => setProfile({ ...profile, mobile: e.target.value })}/></label><button className="btn btn-dark">Save profile</button><label>Appearance<select value={theme} onChange={(e) => saveTheme(e.target.value)}><option value="light">Light mode</option><option value="dark">Dark mode</option></select></label>{message && <div className="notice" role="status">{message}</div>}</form></main>;
}

export function ParticipantHistory() {
  const [rows, setRows] = useState([]), [message, setMessage] = useState('');
  useEffect(() => { registrationService.mine().then(setRows).catch((e) => setMessage(e.message)); }, []);
  return <main className="page-shell"><div className="page-head"><div className="eyebrow dark-eyebrow">YOUR PAST GATHERINGS</div><h1>Registration <em>history.</em></h1><p>Registration details retain the information you submitted at the time.</p></div>{message && <div className="notice">{message}</div>}{rows.length ? <div className="table-wrap"><table><thead><tr><th>EVENT</th><th>DATE</th><th>TYPE</th><th>VENUE</th><th>REGISTERED</th><th>REGISTRATION</th><th>ATTENDANCE</th></tr></thead><tbody>{rows.map((r) => <tr key={r.id}><td>{r.event.title}</td><td>{showDate(r.event.eventDate)}</td><td>{r.event.eventType || '—'}</td><td>{r.event.venueName || r.event.location}</td><td>{showDate(r.registeredAt)}</td><td>{r.status}</td><td>{r.attendance || 'NOT_ATTENDED'}</td></tr>)}</tbody></table></div> : <Empty title="No history yet." body="Your registrations will appear here."/>}</main>;
}

export function OrganizerHistory() {
  const [rows, setRows] = useState([]), [message, setMessage] = useState('');
  useEffect(() => { api.get('/organizer/history').then((r) => setRows(r.data.data.activities)).catch((e) => setMessage(e.message)); }, []);
  return <main className="page-shell organizer-page"><div className="page-head"><div className="eyebrow dark-eyebrow">YOUR ORGANIZER RECORD</div><h1>Activity <em>history.</em></h1><p>Event changes and organizer actions from your account.</p></div>{message && <div className="notice">{message}</div>}{rows.length ? <div className="table-wrap"><table><thead><tr><th>ACTION</th><th>DETAILS</th><th>DATE</th></tr></thead><tbody>{rows.map((r) => <tr key={r.id}><td>{r.action}</td><td>{r.description}</td><td>{showDate(r.createdAt)}</td></tr>)}</tbody></table></div> : <Empty title="No activity yet." body="Event activity will be recorded here."/>}</main>;
}

export function OrganizerFeedback() {
  const [rows, setRows] = useState([]), [message, setMessage] = useState('');
  useEffect(() => { api.get('/organizer/feedback').then((r) => setRows(r.data.data.feedback)).catch((e) => setMessage(e.message)); }, []);
  return <main className="page-shell organizer-page"><div className="page-head"><div className="eyebrow dark-eyebrow">WHAT PEOPLE SHARED</div><h1>Event <em>feedback.</em></h1></div>{message && <div className="notice">{message}</div>}{rows.length ? <div className="table-wrap"><table><thead><tr><th>ID</th><th>PARTICIPANT</th><th>EVENT</th><th>FEEDBACK</th><th>RATING</th><th>SUBMITTED</th></tr></thead><tbody>{rows.map((r) => <tr key={r.id}><td>{r.id.slice(0, 8)}</td><td>{r.user.name}</td><td>{r.event.title}</td><td>{r.content}</td><td>{r.rating ?? '—'}</td><td>{showDate(r.createdAt)}</td></tr>)}</tbody></table></div> : <Empty title="No feedback yet." body="Feedback submissions will show here when available."/>}</main>;
}
