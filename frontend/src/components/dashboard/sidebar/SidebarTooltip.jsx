import React from 'react';

export default function SidebarTooltip({ label, children, disabled }) {
  if (disabled) return children;
  return (
    <span className="app-sidebar-tooltip-wrap">
      {children}
      <span className="app-sidebar-tooltip" role="tooltip">{label}</span>
    </span>
  );
}
