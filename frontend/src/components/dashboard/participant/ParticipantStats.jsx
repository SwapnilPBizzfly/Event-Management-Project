import React from 'react';
import { CalendarDays, CheckCircle2, Ticket, X } from 'lucide-react';
import { Skeleton, StatCard } from '../../common/ui';

const STATS = [
  {
    key: 'totalRegistrations',
    label: 'Total registrations',
    hint: 'All active registrations',
    icon: Ticket,
    tone: 'amber',
    to: '/participant/registrations',
  },
  {
    key: 'myRegistrations',
    label: 'My registrations',
    hint: 'Upcoming events',
    icon: Ticket,
    tone: 'amber',
    to: '/participant/registrations?filter=upcoming',
  },
  {
    key: 'completedEvents',
    label: 'Completed events',
    hint: 'Events attended',
    icon: CheckCircle2,
    tone: 'green',
    to: '/participant/completed',
  },
  {
    key: 'cancelledEvents',
    label: 'Cancelled events',
    hint: 'Registrations cancelled',
    icon: X,
    tone: 'indigo',
    to: '/participant/cancelled',
  },
  {
    key: 'missedEvents',
    label: 'Missed events',
    hint: 'Ended without attendance',
    icon: CalendarDays,
    tone: 'amber',
    to: '/participant/missed',
  },
];

export default function ParticipantStats({ counts = {}, loading = false }) {
  if (loading) {
    return (
      <div className="stat-grid participant-stats" aria-busy="true">
        {STATS.map((stat) => (
          <article className="stat-card participant-stat-skeleton" key={stat.key}>
            <Skeleton rows={2} />
          </article>
        ))}
      </div>
    );
  }

  return (
    <div className="stat-grid participant-stats">
      {STATS.map((stat) => (
        <StatCard
          key={stat.key}
          label={stat.label}
          value={counts[stat.key] ?? 0}
          hint={stat.hint}
          icon={stat.icon}
          tone={stat.tone}
          to={stat.to}
        />
      ))}
    </div>
  );
}
