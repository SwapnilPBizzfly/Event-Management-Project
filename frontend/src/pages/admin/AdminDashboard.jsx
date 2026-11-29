import React, { useEffect, useState } from 'react';
import { Activity, CalendarDays, CheckCircle2, Clock3, Ticket, TrendingUp, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { adminService } from '../../services/adminService';
import { AdminNotice, AdminPageHeading, StatCard, StatusBadge } from '../../components/admin/AdminPrimitives';

function MonthlyChart({ series }) {
  const rows = new Map(series.map((item) => [new Date(item.month).toISOString().slice(0, 7), item.count]));
  const months = Array.from({ length: 12 }, (_, index) => { const date = new Date(); date.setUTCDate(1); date.setUTCMonth(date.getUTCMonth() - (11 - index)); const key = date.toISOString().slice(0, 7); return { key, label: date.toLocaleDateString(undefined, { month: 'short' }), value: rows.get(key) || 0 }; });
  const max = Math.max(...months.map((item) => item.value), 1);
  return <div className="admin-chart-bars" aria-label="Monthly registrations chart">{months.map((item) => <div className="admin-chart-col" key={item.key}><div className="admin-chart-track"><span style={{ height: `${Math.max(item.value ? 5 : 0, item.value / max * 100)}%` }} title={`${item.value} registrations`}/></div><small>{item.label}</small></div>)}</div>;
}

export default function AdminDashboard() {
  const [stats, setStats] = useState(null); const [analytics, setAnalytics] = useState(null); const [error, setError] = useState(''); const [loading, setLoading] = useState(true);
  const [trendKey, setTrendKey] = useState('monthlyRegistrations');
  async function load() { setLoading(true); setError(''); try { const [summary, trends] = await Promise.all([adminService.stats(), adminService.analytics()]); setStats(summary); setAnalytics(trends); } catch (err) { setError(err.message); } finally { setLoading(false); } }
  useEffect(() => { load(); }, []);
  return <>
    <AdminPageHeading eyebrow="PLATFORM OVERVIEW" title="Good morning, admin." description="A live view of your Eventora community and event activity."/>
    <AdminNotice error={error} retry={load}/>
    {loading && !stats ? <div className="admin-state"><span className="admin-spinner"/>Loading platform data…</div> : stats && <>
      <section className="admin-stat-grid">
        <StatCard label="Total users" value={stats.totalUsers} note="All platform accounts" icon={Users}/>
        <StatCard label="Organizers" value={stats.totalOrganizers} note="Event creators" icon={CalendarDays} tone="violet"/>
        <StatCard label="Participants" value={stats.totalParticipants} note="Community members" icon={Users} tone="mint"/>
        <StatCard label="Total events" value={stats.totalEvents} note="Across all organizers" icon={Ticket} tone="amber"/>
        <StatCard label="Upcoming events" value={stats.upcomingEvents} note="Approved and scheduled" icon={Clock3} tone="blue"/>
        <StatCard label="Completed events" value={stats.completedEvents} note="Past or marked complete" icon={CheckCircle2} tone="mint"/>
        <StatCard label="Registrations" value={stats.totalRegistrations} note="All registration records" icon={TrendingUp} tone="violet"/>
        <StatCard label="Awaiting approval" value={stats.pendingEventApprovals} note="Needs your review" icon={Activity} tone="amber"/>
      </section>
      <section className="admin-dashboard-grid"><article className="admin-panel admin-trend-panel"><div className="admin-panel-heading"><div><span className="admin-eyebrow">PLATFORM TRENDS</span><h2>Community growth</h2></div><select className="admin-chart-select" aria-label="Select trend chart" value={trendKey} onChange={(event) => setTrendKey(event.target.value)}><option value="monthlyRegistrations">Registrations</option><option value="monthlyUsers">New users</option><option value="monthlyEvents">Events created</option></select></div><MonthlyChart series={analytics?.[trendKey] || []}/><div className="admin-chart-legend"><span><i/> {trendKey === 'monthlyRegistrations' ? 'Registrations' : trendKey === 'monthlyUsers' ? 'New accounts' : 'Events created'}</span></div></article>
        <article className="admin-panel"><div className="admin-panel-heading"><div><span className="admin-eyebrow">EVENT MIX</span><h2>By category</h2></div></div><div className="admin-category-list">{analytics?.eventsByCategory?.length ? analytics.eventsByCategory.slice(0, 6).map((item, index) => <div className="admin-category-row" key={item.id}><span className={`admin-category-dot dot-${index % 5}`}/><span>{item.name}</span><strong>{item.count}</strong></div>) : <p className="admin-muted">No event categories yet.</p>}</div><div className="admin-organizer-performance"><div className="admin-eyebrow">ORGANIZER PERFORMANCE</div>{analytics?.organizerPerformance?.slice(0, 4).map((item) => <div key={item.id}><span>{item.name}</span><strong>{item.events} events</strong></div>)}{!analytics?.organizerPerformance?.length && <p className="admin-muted">No organizer activity yet.</p>}</div></article>
      </section>
      <section className="admin-dashboard-grid admin-dashboard-bottom"><article className="admin-panel"><div className="admin-panel-heading"><div><span className="admin-eyebrow">REVIEW QUEUE</span><h2>Events awaiting approval</h2></div><Link to="/admin/events">View all →</Link></div><div className="admin-feed">{(stats.pendingEvents || []).map((event) => <div className="admin-feed-row" key={event.id}><span className="admin-feed-icon"><CalendarDays size={17}/></span><div><strong>{event.title}</strong><small>{event.organizer.name} · {new Date(event.createdAt).toLocaleDateString()}</small></div><StatusBadge value={event.status}/></div>)}{!stats.pendingEvents?.length && <p className="admin-muted">Your review queue is clear.</p>}</div></article>
        <article className="admin-panel"><div className="admin-panel-heading"><div><span className="admin-eyebrow">AUDIT TRAIL</span><h2>Recent admin activity</h2></div><Link to="/admin/activity">All activity →</Link></div><div className="admin-feed">{(stats.recentAdminActivities || []).slice(0, 5).map((item) => <div className="admin-feed-row" key={item.id}><span className="admin-feed-icon"><Activity size={17}/></span><div><strong>{item.action.replaceAll('_', ' ').toLowerCase()}</strong><small>{item.description}</small></div><time>{new Date(item.createdAt).toLocaleDateString()}</time></div>)}{!stats.recentAdminActivities?.length && <p className="admin-muted">Admin actions will appear here as they happen.</p>}</div></article></section>
      <section className="admin-dashboard-grid admin-dashboard-bottom"><article className="admin-panel"><div className="admin-panel-heading"><div><span className="admin-eyebrow">NEW TO EVENTORA</span><h2>Recently joined users</h2></div><Link to="/admin/users">Manage users →</Link></div><div className="admin-feed">{(stats.recentUsers || []).slice(0, 5).map((user) => <div className="admin-feed-row" key={user.id}><span className="admin-feed-icon"><Users size={17}/></span><div><strong>{user.name}</strong><small>{user.email}</small></div><StatusBadge value={user.role}/></div>)}{!stats.recentUsers?.length && <p className="admin-muted">No users yet.</p>}</div></article>
        <article className="admin-panel"><div className="admin-panel-heading"><div><span className="admin-eyebrow">REGISTRATION ACTIVITY</span><h2>Latest registrations</h2></div><Link to="/admin/registrations">View all →</Link></div><div className="admin-feed">{(stats.recentRegistrations || []).slice(0, 5).map((item) => <div className="admin-feed-row" key={item.id}><span className="admin-feed-icon"><Ticket size={17}/></span><div><strong>{item.participant.name} · {item.event.title}</strong><small>{new Date(item.updatedAt).toLocaleDateString()}</small></div><StatusBadge value={item.status}/></div>)}{!stats.recentRegistrations?.length && <p className="admin-muted">No registrations yet.</p>}</div></article></section>
      <section className="admin-panel admin-recent-events"><div className="admin-panel-heading"><div><span className="admin-eyebrow">EVENT ACTIVITY</span><h2>Recently created and approved events</h2></div><Link to="/admin/events">Manage events →</Link></div><div className="admin-feed">{(stats.recentEvents || []).slice(0, 5).map((event) => <div className="admin-feed-row" key={event.id}><span className="admin-feed-icon"><CalendarDays size={17}/></span><div><strong>{event.title}</strong><small>{event.organizer.name} · {new Date(event.createdAt).toLocaleDateString()}</small></div><StatusBadge value={event.status}/></div>)}{!stats.recentEvents?.length && <p className="admin-muted">No events have been created yet.</p>}</div></section>
      <div className="admin-dashboard-footnote">Dashboard metrics reflect current records in the platform database.</div>
    </>}
  </>;
}
