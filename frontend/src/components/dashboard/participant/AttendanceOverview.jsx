import React from 'react';
import { Activity } from 'lucide-react';
import { Skeleton } from '../../common/ui';

const METRICS = [
  { key: 'attended', label: 'Attended' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'missed', label: 'Missed' },
];

export default function AttendanceOverview({ attendance = {}, loading = false }) {
  return (
    <section className="dashboard-panel participant-overview-panel" aria-labelledby="participant-attendance-title">
      <div className="panel-heading">
        <div>
          <span className="eyebrow dark-eyebrow">ATTENDANCE OVERVIEW</span>
          <h2 id="participant-attendance-title">Your event activity</h2>
        </div>
        <Activity size={18} aria-hidden="true" />
      </div>
      {loading ? (
        <Skeleton rows={1} className="participant-overview-skeleton" />
      ) : (
        <div className="attendance-metrics">
          {METRICS.map((metric) => (
            <div className="attendance-metric" key={metric.key}>
              <span>{metric.label}</span>
              <strong>{attendance[metric.key] ?? 0}</strong>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
