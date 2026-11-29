import { useEffect, useRef, useState } from 'react';
import { api } from '../services/api';

// The profile photo is served by an authenticated endpoint, so it cannot be
// used directly as an <img src>. This hook loads it as a private object URL
// and refreshes it whenever the account publishes a new avatar version.
export function useAccountAvatar(user) {
  const [url, setUrl] = useState('');
  const urlRef = useRef('');
  const enabled = Boolean(user?.hasPhoto);
  const version = user?.avatarVersion || 0;

  function clear() {
    if (urlRef.current && typeof URL !== 'undefined') URL.revokeObjectURL(urlRef.current);
    urlRef.current = '';
    setUrl('');
  }

  useEffect(() => {
    if (!enabled) {
      clear();
      return undefined;
    }
    let active = true;
    api.get('/profile/photo', { responseType: 'blob' })
      .then((response) => {
        if (!active) return;
        if (urlRef.current && typeof URL !== 'undefined') URL.revokeObjectURL(urlRef.current);
        const next = URL.createObjectURL(response.data);
        urlRef.current = next;
        setUrl(next);
      })
      .catch(() => { if (active) clear(); });
    return () => { active = false; };
  }, [enabled, version]);

  useEffect(() => () => {
    if (urlRef.current && typeof URL !== 'undefined') URL.revokeObjectURL(urlRef.current);
  }, []);

  return url;
}
