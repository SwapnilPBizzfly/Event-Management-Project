import { useCallback, useEffect, useState } from 'react';
import { eventService } from '../services/eventService';

export default function useHomeEvents() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');

    eventService.list({ limit: 12 })
      .then((result) => {
        const items = Array.isArray(result?.events) ? result.events : [];
        if (active) setEvents(items);
      })
      .catch((issue) => {
        if (active) setError(issue?.message || 'Events could not be loaded.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [reloadToken]);

  const reload = useCallback(() => setReloadToken((token) => token + 1), []);

  return { events, loading, error, reload };
}
