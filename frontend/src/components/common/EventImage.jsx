import React, { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { mediaUrl } from '../../utils/mediaUrl';

// Resilient cover renderer shared by cards, detail pages and management tables.
// It never leaves a broken <img> in the DOM and supplies a themed placeholder
// while loading or when the asset is unavailable.
export default function EventImage({
  src,
  alt = '',
  className = '',
  fallbackLabel = 'Event',
  eager = false,
  children,
  ...imgProps
}) {
  const resolved = mediaUrl(src);
  const [status, setStatus] = useState(resolved ? 'loading' : 'empty');

  useEffect(() => {
    setStatus(resolved ? 'loading' : 'empty');
  }, [resolved]);

  return (
    <div className={`event-image event-image-${status} ${className}`.trim()}>
      {resolved && status !== 'error' && (
        <img
          src={resolved}
          alt={alt}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          onLoad={() => setStatus('ready')}
          onError={() => setStatus('error')}
          {...imgProps}
        />
      )}
      {status === 'loading' && <span className="event-image-skeleton" aria-hidden="true" />}
      {(!resolved || status === 'error') && (
        <span className="event-image-fallback" role="img" aria-label={`${fallbackLabel} cover placeholder`}>
          <ImageOff size={22} aria-hidden="true" />
          <span>{fallbackLabel}</span>
        </span>
      )}
      {children}
    </div>
  );
}
