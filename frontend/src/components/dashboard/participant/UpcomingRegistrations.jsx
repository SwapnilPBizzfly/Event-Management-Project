import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, MapPin } from 'lucide-react';
import { EmptyState, Skeleton } from '../../common/ui';

const datePart = (value, options) => new Date(value).toLocaleDateString(undefined, options);
const dateTime = (value) => new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export default function UpcomingRegistrations({ registrations = [], loading = false }) {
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
          {registrations.map((row) => (
            <article key={row.id}>
              <div className="reg-date">
                <strong>{datePart(row.event.eventDate, { day: '2-digit' })}</strong>
                <span>{datePart(row.event.eventDate, { month: 'short' }).toUpperCase()}</span>
              </div>
              <div className="participant-upcoming-copy">
                <h3>{row.event.title}</h3>
                <p>
                  <CalendarDays size={14} aria-hidden="true" />
                  {dateTime(row.event.eventDate)}
                  <MapPin size={14} aria-hidden="true" />
                  {row.event.venueName || row.event.location}
                </p>
              </div>
              <Link className="btn btn-outline btn-sm" to={`/participant/events/${row.event.id}`}>Details</Link>
            </article>
          ))}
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
