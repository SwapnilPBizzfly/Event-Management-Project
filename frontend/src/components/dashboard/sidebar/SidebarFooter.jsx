import React from 'react';
import { LogOut, Settings } from 'lucide-react';
import { getAccountPath, isNavItemActive } from '../../navigation/navConfig';
import SidebarItem from './SidebarItem';
import SidebarTooltip from './SidebarTooltip';

export default function SidebarFooter({ role, collapsed, onNavigate, onLogout, locationPathname }) {
  const accountPath = getAccountPath(role);
  const accountActive = isNavItemActive(locationPathname, { to: accountPath });
  return (
    <section className="app-sidebar-footer" aria-label="Account">
      <p className="app-sidebar-group-label" aria-hidden={collapsed ? 'true' : undefined}>
        <span>Account</span>
      </p>
      <ul className="app-sidebar-list app-sidebar-footer-list" aria-label="Account links">
        <SidebarItem
          to={accountPath}
          label="Account & Settings"
          subtitle="Profile · Security · Preferences · Privacy"
          icon={Settings}
          collapsed={collapsed}
          onNavigate={onNavigate}
          active={accountActive}
          className="app-sidebar-footer-link"
        />
        <li className="app-sidebar-item">
          <SidebarTooltip label="Log out" disabled={!collapsed}>
            <button
              type="button"
              className="app-sidebar-link app-sidebar-footer-link app-sidebar-logout"
              onClick={onLogout}
              aria-label={collapsed ? 'Log out' : undefined}
              title={collapsed ? 'Log out' : undefined}
            >
              <span className="app-sidebar-link-icon" aria-hidden="true">
                <LogOut size={20} strokeWidth={1.9} />
              </span>
              <span className="app-sidebar-link-text">
                <span className="app-sidebar-link-label">Log out</span>
              </span>
            </button>
          </SidebarTooltip>
        </li>
      </ul>
    </section>
  );
}
