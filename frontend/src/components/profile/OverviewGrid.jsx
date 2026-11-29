import React from 'react';
import { CalendarCheck2, CalendarDays, CircleCheck, Ticket, Users, XCircle } from 'lucide-react';
import { StatCard } from '../common/ui';
import { useTheme } from '../../context/ThemeContext';

const organizerStats = [
  ['Total events created', 'totalEventsCreated', CalendarDays],
  ['Total participants', 'totalParticipants', Users],
];
const participantStats = [
  ['Total registrations', 'totalRegistrations', Ticket],
  ['Upcoming events', 'upcomingEvents', CalendarDays],
  ['Completed events', 'completedEvents', CircleCheck],
  ['Cancelled registrations', 'cancelledRegistrations', XCircle],
];

export function OverviewGrid({ role, overview, preferences }) {
  const { formatDate } = useTheme();
  const memberSince = overview?.accountCreatedAt ? formatDate(overview.accountCreatedAt) : '—';
  const stats = role === 'ORGANIZER' ? organizerStats : participantStats;
  const cards = stats.map(([label, key, Icon]) => (
    <StatCard key={key} label={label} value={overview?.[key] ?? 0} icon={Icon} tone="amber"/>
  ));
  if (role === 'ORGANIZER') {
    cards.push(<StatCard key="verification" label="Verification status" value={overview?.verificationStatus || 'PENDING'} icon={CircleCheck} tone="green"/>);
    cards.push(<StatCard key="created" label="Member since" value={memberSince} icon={CalendarCheck2} tone="amber"/>);
  } else {
    cards.push(<StatCard key="created" label="Member since" value={memberSince} icon={CalendarCheck2} tone="amber"/>);
  }
  return <section className="dashboard-panel profile-overview" aria-label="Account overview">
    <div className="panel-heading"><h2>{role === 'ORGANIZER' ? 'Organizer overview' : 'Participation overview'}</h2><p>Live figures from your Eventora account.</p></div>
    <div className="stat-grid profile-stat-grid">{cards}</div>
  </section>;
}
