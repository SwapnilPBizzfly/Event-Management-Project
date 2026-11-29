import React from 'react';
import { isGroupActive } from '../../navigation/navConfig';
import SidebarItem from './SidebarItem';

export default function SidebarSection({ group, collapsed, onNavigate, locationPathname }) {
  const active = isGroupActive(locationPathname, group);
  return (
    <section className={`app-sidebar-group ${active ? 'is-active' : ''}`} aria-label={group.label}>
      <p className="app-sidebar-group-label" aria-hidden={collapsed ? 'true' : undefined}>
        <span>{group.label}</span>
      </p>
      <ul className="app-sidebar-list">
        {group.items.map((item) => (
          <SidebarItem
            key={item.to}
            {...item}
            collapsed={collapsed}
            onNavigate={onNavigate}
          />
        ))}
      </ul>
    </section>
  );
}
