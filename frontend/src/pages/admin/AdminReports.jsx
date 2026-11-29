import React, { useEffect, useState } from 'react';
import { Download, FileBarChart2 } from 'lucide-react';
import { adminService } from '../../services/adminService';
import { AdminNotice, AdminPageHeading, AdminTable, StatusBadge } from '../../components/admin/AdminPrimitives';

const date = (value) => value ? new Date(value).toLocaleDateString() : '—';

function exportCsv(filename, rows) {
  if (!rows.length) return;
  const columns = Object.keys(rows[0]).filter((key) => key !== 'id');
  const escape = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`;
  const contents = [columns.map(escape).join(','), ...rows.map((row) => columns.map((key) => escape(row[key])).join(','))].join('\r\n');
  const url = URL.createObjectURL(new Blob([contents], { type: 'text/csv;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${filename}-${new Date().toISOString().slice(0, 10)}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export default function AdminReports() {
  const today = new Date().toISOString().slice(0, 10);
  const [from, setFrom] = useState(`${today.slice(0, 7)}-01`);
  const [to, setTo] = useState(today);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true); setError('');
    try { setData(await adminService.reports({ from: `${from}T00:00:00.000Z`, to: `${to}T23:59:59.999Z` })); }
    catch (issue) { setError(issue.message); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  const users = (data?.users || []).map((row) => ({ id: row.id, Name: row.name, Email: row.email, Role: row.role, Joined: date(row.createdAt) }));
  const events = (data?.events || []).map((row) => ({ id: row.id, Event: row.title, Organizer: row.organizer?.name, Category: row.category?.name || 'Uncategorized', Status: row.status, Registrations: row._count?.registrations || 0, Date: date(row.eventDate) }));
  const organizers = (data?.organizers || []).map((row) => ({ id: row.id, Organizer: row.name, Email: row.email, Events: row.eventCount, Registrations: row.registrations }));
  const registrations = (data?.registrations || []).map((row) => ({ id: row.id, Participant: row.participant.name, Email: row.participant.email, Event: row.event.title, Status: row.status, Registered: date(row.registeredAt) }));

  return <>
    <AdminPageHeading eyebrow="PLATFORM INSIGHTS" title="Reports & analytics" description="Explore Eventora platform performance and export report data."/>
    <AdminNotice error={error} retry={load}/>
    <section className="admin-report-controls"><div><span className="admin-report-icon"><FileBarChart2/></span><div><strong>Report period</strong><small>Filter users, events, and registrations by creation date.</small></div></div><label>From<input type="date" value={from} max={to} onChange={(event) => setFrom(event.target.value)}/></label><label>To<input type="date" value={to} min={from} max={today} onChange={(event) => setTo(event.target.value)}/></label><button className="admin-primary-button" onClick={load} disabled={loading}>Apply dates</button></section>
    <section className="admin-report-grid">
      <article className="admin-panel"><div className="admin-panel-heading"><h2>User registrations</h2><button className="admin-secondary-button" onClick={() => exportCsv('eventora-users', users)}><Download size={15}/> Export CSV</button></div><AdminTable columns={[{ key: 'Name', label: 'Name' }, { key: 'Email', label: 'Email' }, { key: 'Role', label: 'Role', render: (row) => <StatusBadge value={row.Role}/> }, { key: 'Joined', label: 'Joined' }]} rows={users} loading={loading}/></article>
      <article className="admin-panel"><div className="admin-panel-heading"><h2>Event performance</h2><button className="admin-secondary-button" onClick={() => exportCsv('eventora-events', events)}><Download size={15}/> Export CSV</button></div><AdminTable columns={[{ key: 'Event', label: 'Event' }, { key: 'Organizer', label: 'Organizer' }, { key: 'Category', label: 'Category' }, { key: 'Status', label: 'Status', render: (row) => <StatusBadge value={row.Status}/> }, { key: 'Registrations', label: 'Registrations' }, { key: 'Date', label: 'Date' }]} rows={events} loading={loading}/></article>
      <article className="admin-panel"><div className="admin-panel-heading"><h2>Organizer performance</h2><button className="admin-secondary-button" onClick={() => exportCsv('eventora-organizers', organizers)}><Download size={15}/> Export CSV</button></div><AdminTable columns={[{ key: 'Organizer', label: 'Organizer' }, { key: 'Email', label: 'Email' }, { key: 'Events', label: 'Events' }, { key: 'Registrations', label: 'Registrations' }]} rows={organizers} loading={loading}/></article>
      <article className="admin-panel"><div className="admin-panel-heading"><h2>Registration report</h2><button className="admin-secondary-button" onClick={() => exportCsv('eventora-registrations', registrations)}><Download size={15}/> Export CSV</button></div><AdminTable columns={[{ key: 'Participant', label: 'Participant' }, { key: 'Email', label: 'Email' }, { key: 'Event', label: 'Event' }, { key: 'Status', label: 'Status', render: (row) => <StatusBadge value={row.Status}/> }, { key: 'Registered', label: 'Registered' }]} rows={registrations} loading={loading}/></article>
    </section>
    {data && <section className="admin-panel admin-category-report"><div className="admin-panel-heading"><div><span className="admin-eyebrow">EVENT CATEGORY REPORT</span><h2>Events by category</h2></div><button className="admin-secondary-button" onClick={() => exportCsv('eventora-categories', data.categories)}><Download size={15}/> Export CSV</button></div><div className="admin-category-report-list">{data.categories.map((row) => <div key={row.id || row.name}><span>{row.name}</span><strong>{row.eventCount}</strong></div>)}{!data.categories.length && <p className="admin-muted">No categories have been created.</p>}</div></section>}
  </>;
}
