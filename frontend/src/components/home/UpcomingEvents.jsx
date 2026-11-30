import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarCheck2 } from 'lucide-react';
import EventImage from '../common/EventImage';
import { LoadingState } from '../common/ui';
import { eventDetailPath, formatShortDate } from '../../utils/eventPaths';

export default function UpcomingEvents({ events, loading, role }) {
  return <section className="home-upcoming-section" aria-labelledby="home-upcoming-title">
    <div className="home-section-inner">
      <div className="section-heading">
        <div>
          <div className="eyebrow dark-eyebrow">WHAT’S COMING UP</div>
          <h2 id="home-upcoming-title">More good things <em>ahead.</em></h2>
        </div>
        <Link className="text-link" to="/events">Browse the calendar <ArrowRight size={15}/></Link>
      </div>
      {loading ? <LoadingState label="Loading upcoming events…"/> : events.length ? (
        <div className="home-upcoming-list">
          {events.slice(0, 6).map((event) => (
            <Link className="home-upcoming-item" key={event.id} to={eventDetailPath(event.id, role)}>
              <span className="home-upcoming-thumb">
                <EventImage src={event.imageUrl} alt={`Cover for ${event.title}`} fallbackLabel={event.eventType || 'Event'}/>
              </span>
              <span className="home-upcoming-date">
                <CalendarCheck2 size={17}/>{formatShortDate(event.eventDate)}
              </span>
              <span className="home-upcoming-copy">
                <strong>{event.title}</strong>
                <small>{event.eventType || 'Eventora event'} · {event.venueName || event.location}</small>
              </span>
              <ArrowRight size={16}/>
            </Link>
          ))}
        </div>
      ) : (
        <p className="home-muted">No upcoming events have been published yet.</p>
      )}
    </div>
  </section>;
}
