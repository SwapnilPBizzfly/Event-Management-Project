import React from 'react';
import { Sparkles } from 'lucide-react';

export default function FloatingBadge({ className = '', lines = ['MAKE', 'IT A', 'MOMENT'], Icon = Sparkles }) {
  return <div className={`gather-floating-badge ${className}`}>
    <span className="gather-floating-badge-icon"><Icon size={19} strokeWidth={2.2} /></span>
    <span className="gather-floating-badge-copy">
      {lines.map((line) => <span key={line}>{line}</span>)}
    </span>
  </div>;
}
