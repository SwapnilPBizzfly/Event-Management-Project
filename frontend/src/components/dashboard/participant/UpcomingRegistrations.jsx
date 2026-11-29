import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, MapPin } from 'lucide-react';
import { EmptyState, Skeleton } from '../../common/ui';
import { useTheme } from '../../../context/ThemeContext';

export default function UpcomingRegistrations({ registrations = [], loading = false }) {
  const { formatDateTime, formatDateParts } = useTheme();
  return (
    <section className="participant-upcoming" aria-labelledby="participant-upcoming-title">
      <div className="section-heading">
        <div>
          <span className="eyebrow dark-eyebrow">COMING UP</span>
          <h2 id="participant-upcoming-title">Your next gatherings.</h2>
        </div>
        <Link className="text-link" to="/participant/registrations?filter=upcoming">
          All registrations <ArrowRight size={14} />
        </Link>
      </div>
      {loading ? (
        <Skeleton rows={2} />
      ) : registrations.length ? (
        <div className="upcoming-list">
          {registrations.map((row) => {
            const parts = formatDateParts(row.event.eventDate);
            return (
              <article key={row.id}>
                <div className="reg-date">
                  <strong>{parts.day}</strong>
                  <span>{parts.month}</span>
                </div>
                <div className="participant-upcoming-copy">
                  <h3>{row.event.title}</h3>
                  <p>
                    <CalendarDays size={14} aria-hidden="true" />
                    {formatDateTime(row.event.eventDate)}
                    <MapPin size={14} aria-hidden="true" />
                    {row.event.venueName || row.event.location}
                  </p>
                </div>
                <Link className="btn btn-outline btn-sm" to={`/participant/events/${row.event.id}`}>Details</Link>
              </article>
            );
          })}
        </div>
      ) : (
        <EmptyState
          icon={CalendarDays}
          title="Nothing on the calendar yet."
          body="Browse events to find your next gathering."
          action={<Link className="btn btn-primary btn-sm" to="/participant/events">Browse events</Link>}
        />
      )}
    </section>
  );
}
