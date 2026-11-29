import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { isNavItemActive } from '../../navigation/navConfig';
import SidebarTooltip from './SidebarTooltip';

export default function SidebarItem({
  to,
  end,
  label,
  subtitle,
  icon: Icon,
  collapsed,
  onNavigate,
  active: activeOverride,
  className = '',
  trailing = null,
}) {
  const location = useLocation();
  const routeActive = activeOverride ?? isNavItemActive(location.pathname, { to, end });
  return (
    <li className="app-sidebar-item">
      <SidebarTooltip label={label} disabled={!collapsed}>
        <NavLink
          to={to}
          end={end}
          onClick={onNavigate}
          className={({ isActive }) => [
            'app-sidebar-link',
            subtitle ? 'has-subtitle' : '',
            className,
            isActive || routeActive ? 'is-active' : '',
          ].filter(Boolean).join(' ')}
          aria-current={routeActive ? 'page' : undefined}
          aria-label={collapsed ? label : undefined}
          title={collapsed ? label : undefined}
        >
          {({ isActive }) => {
            const active = isActive || routeActive;
            return (
              <>
                <span className="app-sidebar-link-icon" aria-hidden="true">
                  <Icon size={20} strokeWidth={1.9} />
                </span>
                <span className="app-sidebar-link-text">
                  <span className="app-sidebar-link-label">{label}</span>
                  {subtitle ? <small className="app-sidebar-link-subtitle" aria-hidden="true">{subtitle}</small> : null}
                </span>
                {trailing}
                {active ? <span className="app-sidebar-active-indicator" aria-hidden="true" /> : null}
              </>
            );
          }}
        </NavLink>
      </SidebarTooltip>
    </li>
  );
}
