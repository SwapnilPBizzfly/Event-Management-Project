import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import EventCard from '../common/EventCard';
import { ErrorState, LoadingState } from '../common/ui';

export default function FeaturedEvents({ events, loading, error, onRetry }) {
  return <section className="events-section home-featured" aria-labelledby="featured-events-title">
    <div className="section-heading">
      <div>
        <div className="eyebrow dark-eyebrow">HANDPICKED FOR YOUR CALENDAR</div>
        <h2 id="featured-events-title">Featured <em>events.</em></h2>
      </div>
      <Link className="text-link" to="/events">Explore all events <ArrowRight size={15}/></Link>
    </div>
    {error ? <ErrorState message={error} onRetry={onRetry}/> : loading ? <LoadingState label="Finding good things…"/> : events.length ? (
      <div className="event-grid">{events.map((event) => <EventCard key={event.id} event={event}/>)}</div>
    ) : (
      <div className="empty">
        <h3>New gatherings are on the way.</h3>
        <p>Once organizers publish events, they’ll appear here.</p>
      </div>
    )}
  </section>;
}
