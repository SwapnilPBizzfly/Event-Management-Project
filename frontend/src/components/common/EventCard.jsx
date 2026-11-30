import { ArrowRight, CalendarDays, MapPin, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { isOrganizer } from '../../utils/roles';
import { useTheme } from '../../context/ThemeContext';
import EventImage from './EventImage';

export default function EventCard({ event }) {
  const { user } = useAuth();
  const { formatDateTime, formatDateParts, formatTime } = useTheme();
  const dateParts = formatDateParts(event.eventDate);
  const detailsPath = isOrganizer(user?.role) ? `/organizer/events/${event.id}` : user?.role === 'PARTICIPANT' ? `/participant/events/${event.id}` : `/events/${event.id}`;
  return (
    <article className="event-card">
      <div className="card-art">
        <EventImage src={event.imageUrl} alt={`Cover for ${event.title}`} fallbackLabel={event.eventType || 'Event'}/>
        <div className="art-glow" />
        <span className="art-date">{dateParts.month} {dateParts.day}</span>
        <span className="art-tag"><CalendarDays size={14} />{event.eventType || 'Upcoming'}</span>
        <div className="art-lines" />
      </div>
      <div className="event-card-body">
        <div className="event-meta">
          <span><CalendarDays size={14} />{formatDateTime(event.eventDate)}{event.endAt ? ` – ${formatTime(event.endAt)}` : ''}</span>
          <span><MapPin size={14} />{event.venueName ? `${event.venueName} · ` : ''}{event.city || event.location}</span>
        </div>
        <div className="capacity-line"><Users size={14} />{event.availableCapacity} of {event.capacity} spots left{event.collectMoney ? ` · ${event.amountPerPerson} per person at venue` : ''}</div>
        <h3>{event.title}</h3>
        <p>{event.description}</p>
        <div className="card-bottom">
          <span>Hosted by {event.organizer?.name || 'Event organizer'}</span>
          <Link className="circle-arrow" to={detailsPath} aria-label={`View ${event.title}`}><ArrowRight size={17} /></Link>
        </div>
      </div>
    </article>
  );
}
