import React from 'react';
import { PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import SidebarTooltip from './SidebarTooltip';

export default function SidebarHeader({ collapsed, onToggle, onClose }) {
  const collapseLabel = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
  const CollapseIcon = collapsed ? PanelLeftOpen : PanelLeftClose;
  return (
    <div className="app-sidebar-header">
      <div className="app-sidebar-header-actions">
        <SidebarTooltip label={collapseLabel} disabled={false}>
          <button
            type="button"
            className="app-sidebar-icon-btn app-sidebar-collapse-btn"
            onClick={onToggle}
            aria-label={collapseLabel}
            aria-expanded={!collapsed}
            title={collapseLabel}
          >
            <CollapseIcon size={18} strokeWidth={1.9} />
          </button>
        </SidebarTooltip>
        <button
          type="button"
          className="app-sidebar-icon-btn app-sidebar-close-btn"
          onClick={onClose}
          aria-label="Close navigation"
          title="Close navigation"
        >
          <X size={18} strokeWidth={1.9} />
        </button>
      </div>
    </div>
  );
}
