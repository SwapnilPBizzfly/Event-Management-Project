import React, { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import EventCard from '../../components/common/EventCard';
import Footer from '../../components/common/Footer';
import { DateRangePicker } from '../../components/common/FormControls';
import { ErrorState } from '../../components/common/ui';
import { eventService } from '../../services/eventService';

const blank = { q: '', eventType: '', location: '', venue: '', city: '', startDate: '', endDate: '' };

export default function BrowseEvents() {
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState('open');
  const [filters, setFilters] = useState(() => ({ ...blank, eventType: searchParams.get('eventType') || '' }));
  const [events, setEvents] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [error, setError] = useState('');

  async function load(page = 1, append = false) {
    if (append) setMore(true);
    else setLoading(true);
    setError('');
    try {
      const data = await eventService.list({ ...filters, availableOnly: tab === 'open', limit: 12, page });
      setEvents((current) => append ? [...current, ...data.events] : data.events);
      setPagination(data.pagination);
    } catch (e) {
      setError(e.message);
      if (!append) setEvents([]);
    } finally {
      setLoading(false);
      setMore(false);
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => load(1), 200);
    return () => clearTimeout(timer);
  }, [tab, ...Object.values(filters)]);

  function set(key) {
    return (event) => setFilters((current) => ({ ...current, [key]: event.target.value }));
  }

  const hasFilters = Object.values(filters).some(Boolean);
  const total = pagination?.total ?? events.length;

  return <main className="page-shell">
    <div className="page-head">
      <div className="eyebrow dark-eyebrow">FIND YOUR NEXT THING</div>
      <h1>Good things are <em>happening.</em></h1>
      <p>Browse open registration or see every upcoming event.</p>
    </div>
    <div className="browse-tabs" role="tablist" aria-label="Event availability">
      <button role="tab" aria-selected={tab === 'open'} className={tab === 'open' ? 'active' : ''} onClick={() => setTab('open')}>Open events</button>
      <button role="tab" aria-selected={tab === 'upcoming'} className={tab === 'upcoming' ? 'active' : ''} onClick={() => setTab('upcoming')}>Upcoming events</button>
    </div>
    <section className="browse-filters" aria-label="Event filters">
      <label className="global-search">
        <Search size={17}/>
        <input placeholder="Search event title or description" value={filters.q} onChange={set('q')}/>
        {filters.q && <button type="button" className="icon-button" onClick={() => setFilters((current) => ({ ...current, q: '' }))} aria-label="Clear search"><X size={14}/></button>}
      </label>
      <label>Event type<input value={filters.eventType} onChange={set('eventType')}/></label>
      <label>Location<input value={filters.location} onChange={set('location')}/></label>
      <label>Venue<input value={filters.venue} onChange={set('venue')}/></label>
      <label>City<input value={filters.city} onChange={set('city')}/></label>
      <DateRangePicker
        startDate={filters.startDate}
        endDate={filters.endDate}
        onChange={({ startDate, endDate }) => setFilters((current) => ({ ...current, startDate, endDate }))}
        onClear={() => setFilters((current) => ({ ...current, startDate: '', endDate: '' }))}
      />
      {hasFilters && <button className="btn btn-outline btn-sm" onClick={() => setFilters(blank)}>Clear filters</button>}
    </section>
    {!loading && !error && <p className="result-count" role="status">{total} {total === 1 ? 'event' : 'events'} found</p>}
    {error && <ErrorState message={error} onRetry={() => load(1)}/>}
    {loading ? <div className="loading" role="status">Loading events…</div>
      : events.length ? <>
        <div className="event-grid">{events.map((event) => <EventCard key={event.id} event={event}/>)}</div>
        {pagination && events.length < pagination.total && <div className="load-more"><button className="btn btn-outline" disabled={more} onClick={() => load(pagination.page + 1, true)}>{more ? 'Loading…' : 'Load more events'}</button></div>}
      </>
        : !error && <div className="empty"><h3>{tab === 'open' ? 'No open registrations match.' : 'No upcoming events match.'}</h3><p>Try adjusting your search or clear the filters.</p></div>}
    <Footer/>
  </main>;
}
