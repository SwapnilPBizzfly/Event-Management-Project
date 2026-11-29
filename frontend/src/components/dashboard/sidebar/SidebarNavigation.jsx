import React from 'react';
import SidebarSection from './SidebarSection';

export default function SidebarNavigation({ groups, collapsed, onNavigate, locationPathname }) {
  return (
    <nav className="app-sidebar-nav" aria-label="Primary">
      {groups.map((group, index) => (
        <React.Fragment key={group.id}>
          <SidebarSection
            group={group}
            collapsed={collapsed}
            onNavigate={onNavigate}
            locationPathname={locationPathname}
          />
          {index < groups.length - 1 ? <div className="app-sidebar-divider" aria-hidden="true" /> : null}
        </React.Fragment>
      ))}
    </nav>
  );
}
