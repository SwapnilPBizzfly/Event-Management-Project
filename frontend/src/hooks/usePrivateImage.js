import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../services/api';

// Profile photos and organization logos are served through authenticated
// endpoints. Object URLs are revoked whenever they are replaced or unmounted.
export function usePrivateImage(endpoint, enabled = true) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  const urlRef = useRef('');

  const clear = useCallback(() => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = '';
    setUrl('');
  }, []);

  const refresh = useCallback(() => setVersion((current) => current + 1), []);

  useEffect(() => {
    if (!enabled || !endpoint) return undefined;
    let active = true;
    setError('');
    api.get(endpoint, { responseType: 'blob' })
      .then((response) => {
        if (!active) return;
        const next = URL.createObjectURL(response.data);
        if (urlRef.current) URL.revokeObjectURL(urlRef.current);
        urlRef.current = next;
        setUrl(next);
      })
      .catch((requestError) => {
        if (!active) return;
        clear();
        if (requestError.status !== 404) setError(requestError.message);
      });
    return () => { active = false; };
  }, [endpoint, enabled, version, clear]);

  useEffect(() => () => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
  }, []);

  return { url, error, setError, refresh, clear };
}
