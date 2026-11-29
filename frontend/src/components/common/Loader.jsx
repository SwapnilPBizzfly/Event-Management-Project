import React from 'react';
import { LoaderCircle } from 'lucide-react';

export default function Loader({ label = 'Loading…', size = 16 }) {
  return (
    <span className="ce-loader" role="status" aria-live="polite">
      <LoaderCircle size={size} className="ce-spin" aria-hidden="true" />
      {label}
    </span>
  );
}
