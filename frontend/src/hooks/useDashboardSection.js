import { useCallback, useEffect, useRef, useState } from 'react';

const messageOf = (error) => (typeof error === 'string' ? error : error?.message || 'Something went wrong. Please try again.');

/**
 * Loads one dashboard widget in isolation. A failed widget keeps its own error
 * and retry button, so it cannot blank out unrelated statistics. Stale replies
 * are ignored when filters change or the component unmounts.
 */
export function useDashboardSection(loader, keys = []) {
  const [state, setState] = useState({ data: null, loading: true, error: '' });
  const [attempt, setAttempt] = useState(0);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;
  const signature = JSON.stringify(keys);

  useEffect(() => {
    let active = true;
    setState((current) => ({ ...current, loading: true, error: '' }));
    Promise.resolve()
      .then(() => loaderRef.current())
      .then((data) => { if (active) setState({ data, loading: false, error: '' }); })
      .catch((error) => { if (active) setState({ data: null, loading: false, error: messageOf(error) }); });
    return () => { active = false; };
  }, [signature, attempt]);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  return { ...state, retry };
}
