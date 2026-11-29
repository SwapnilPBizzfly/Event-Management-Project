import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { api } from '../../services/api';

export default function GlobalSearch({ user, open, onOpenChange, inputRef }) {
  const navigate = useNavigate();
  const localRef = useRef(null);
  const field = inputRef || localRef;
  const [term, setTerm] = useState('');
  const [results, setResults] = useState({ events: [], registrations: [], history: [] });
  const superAdmin = user?.role === 'SUPER_ADMIN';
  const organizer = user?.role === 'ADMIN';
  const eventPath = (id) => superAdmin ? `/admin/events` : organizer ? `/organizer/events/${id}` : `/participant/events/${id}`;
  const pages = useMemo(() => {
    if (!user) return [
      { label: 'Browse events', path: '/events' },
      { label: 'Log in', path: '/login' },
      { label: 'Get started', path: '/register' },
    ];
    if (superAdmin) return [
      { label: 'Platform overview', path: '/admin/dashboard' },
      { label: 'Events', path: '/admin/events' },
      { label: 'Payments', path: '/admin/payments' },
      { label: 'Organizer applications', path: '/admin/organizer-applications' },
      { label: 'Settings', path: '/admin/settings' },
    ];
    if (organizer) return [
      { label: 'Dashboard', path: '/organizer/dashboard' },
      { label: 'Events', path: '/organizer/events' },
      { label: 'Create event', path: '/organizer/events/create' },
      { label: 'Participants', path: '/organizer/participants' },
      { label: 'Feedback', path: '/organizer/feedback' },
      { label: 'Finance', path: '/organizer/finance' },
      { label: 'Ticket verification', path: '/organizer/tickets/verify' },
      { label: 'History', path: '/organizer/history' },
      { label: 'Notifications', path: '/organizer/notifications' },
      { label: 'Profile', path: '/organizer/profile' },
      { label: 'Settings', path: '/organizer/settings' },
    ];
    return [
      { label: 'Dashboard', path: '/participant/dashboard' },
      { label: 'Browse events', path: '/participant/events' },
      { label: 'My registrations', path: '/participant/registrations' },
      { label: 'Payments', path: '/participant/payments' },
      { label: 'My tickets', path: '/participant/tickets' },
      { label: 'Notifications', path: '/participant/notifications' },
      { label: 'Profile', path: '/participant/profile' },
      { label: 'Settings', path: '/participant/settings' },
    ];
  }, [user, organizer, superAdmin]);
  const matchingPages = pages.filter((page) => page.label.toLowerCase().includes(term.trim().toLowerCase())).slice(0, 6);

  useEffect(() => {
    const onKey = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        onOpenChange(true);
        setTimeout(() => field.current?.focus(), 0);
      }
      if (event.key === 'Escape') onOpenChange(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onOpenChange, field]);

  useEffect(() => {
    const value = term.trim();
    if (!user || !open || value.length < 2) { setResults({ events: [], registrations: [], history: [] }); return undefined; }
    let active = true;
    const timer = setTimeout(() => api.get('/search', { params: { q: value } }).then((response) => { if (active) setResults(response.data.data); }).catch(() => { if (active) setResults({ events: [], registrations: [], history: [] }); }), 250);
    return () => { active = false; clearTimeout(timer); };
  }, [user, open, term]);

  if (!user) return null;
  const go = (path) => { onOpenChange(false); setTerm(''); navigate(path); };
  const hasResults = results.events.length + results.registrations.length + results.history.length > 0;
  return <>
    <button className="icon-button mobile-search-toggle" aria-label="Open search" onClick={() => { onOpenChange(true); setTimeout(() => field.current?.focus(), 0); }}><Search size={18}/></button>
    <div className="top-search-wrap">
      <div className={`top-search ${open ? 'is-focused' : ''}`}><Search size={17}/><input ref={field} value={term} onFocus={() => onOpenChange(true)} onChange={(event) => setTerm(event.target.value)} placeholder="Search pages, events, people..." aria-label="Global search"/><kbd>Ctrl K</kbd></div>
      {open && <>
        <button className="search-dismiss" aria-label="Close search results" onClick={() => onOpenChange(false)}/>
        <div className="global-search-popover">
          <div className="search-results-heading">{term.trim().length >= 2 ? 'Search results' : 'Quick navigation'}<span>ESC to close</span></div>
          {matchingPages.length > 0 && <div className="global-search-pages" aria-label="Pages">
            {matchingPages.map((page) => <button key={page.path} onClick={() => go(page.path)}><strong>{page.label}</strong><small>Page</small></button>)}
          </div>}
          {term.trim().length >= 2 && <div className="global-search-results">
            {results.events.map((event) => <button key={`event-${event.id}`} onClick={() => go(eventPath(event.id))}><strong>{event.title}</strong><small>Event · {new Date(event.eventDate).toLocaleDateString()} · {event.location}</small></button>)}
            {results.registrations.map((row) => <button key={`registration-${row.id}`} onClick={() => go(organizer ? `/organizer/events/${row.eventId}/participants` : '/participant/registrations')}><strong>{row.event?.title || 'Event registration'}</strong><small>{organizer ? `${row.firstName || ''} ${row.lastName || ''} · ${row.emailSnapshot || ''}` : 'My registration'}</small></button>)}
            {results.history.map((row) => <button key={`history-${row.id}`} onClick={() => go(organizer ? '/organizer/history' : '/participant/history')}><strong>{String(row.action || '').replaceAll('_', ' ')}</strong><small>{row.description} · {new Date(row.createdAt).toLocaleDateString()}</small></button>)}
            {!hasResults && <p>No matching records. Try a different search.</p>}
          </div>}
        </div>
      </>}
    </div>
  </>;
}
