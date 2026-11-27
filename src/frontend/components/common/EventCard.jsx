import { ArrowRight, CalendarDays, MapPin, Users } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function EventCard({ event }) {
  return (
    <article className="event-card">
      <div className="card-art">
        <div className="art-glow" />
        <span className="art-date">{new Date(event.eventDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
        <span className="art-tag"><CalendarDays size={14} /> Upcoming</span>
        <div className="art-lines" />
      </div>
      <div className="event-card-body">
        <div className="event-meta">
          <span><CalendarDays size={14} />{new Date(event.eventDate).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</span>
          <span><MapPin size={14} />{event.location}</span>
        </div>
        <div className="capacity-line"><Users size={14} />{event.availableCapacity} of {event.capacity} spots left</div>
        <h3>{event.title}</h3>
        <p>{event.description}</p>
        <div className="card-bottom">
          <span>Hosted by {event.organizer?.name || 'Event organizer'}</span>
          <Link className="circle-arrow" to={`/events/${event.id}`} aria-label={`View ${event.title}`}><ArrowRight size={17} /></Link>
        </div>
      </div>
    </article>
  );
}
