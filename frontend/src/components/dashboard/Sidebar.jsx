import React, { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, LogOut, Settings, UserRound, X } from 'lucide-react';
import Brand from '../common/Brand';
import { useAuth } from '../../hooks/useAuth';
import {
  getNavigationForRole,
  getProfilePath,
  getRoleMeta,
  getSettingsPath,
  isGroupActive,
  isNavItemActive,
} from '../navigation/navConfig';
import { isOrganizer } from '../../utils/roles';

function SidebarTooltip({ label, children, disabled }) {
  if (disabled) return children;
  return (
    <span className="app-sidebar-tooltip-wrap">
      {children}
      <span className="app-sidebar-tooltip" role="tooltip">{label}</span>
    </span>
  );
}

function NavItem({ item, collapsed, onNavigate }) {
  const location = useLocation();
  const Icon = item.icon;
  const active = isNavItemActive(location.pathname, item);
  const link = (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      className={({ isActive }) => `app-sidebar-link ${isActive || active ? 'is-active' : ''}`}
      aria-current={active ? 'page' : undefined}
      aria-label={collapsed ? item.label : undefined}
    >
      <span className="app-sidebar-link-icon" aria-hidden="true"><Icon size={18} strokeWidth={1.9} /></span>
      <span className="app-sidebar-link-label">{item.label}</span>
      {active && <span className="app-sidebar-active-indicator" aria-hidden="true" />}
    </NavLink>
  );

  return (
    <li className="app-sidebar-item">
      <SidebarTooltip label={item.label} disabled={!collapsed}>{link}</SidebarTooltip>
    </li>
  );
}

export default function Sidebar({ open = false, collapsed = false, onClose = () => {}, onToggle = () => {} }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const asideRef = useRef(null);
  const [mobileView, setMobileView] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 760px)').matches);

  const role = user?.role || 'PARTICIPANT';
  const groups = useMemo(() => getNavigationForRole(role), [role]);
  const roleMeta = getRoleMeta(role);
  const profilePath = getProfilePath(role);
  const settingsPath = getSettingsPath(role);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const media = window.matchMedia('(max-width: 760px)');
    const update = () => setMobileView(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !mobileView) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previous; };
  }, [open, mobileView]);

  useEffect(() => {
    if (open) onClose();
    // Close drawer on route change; intentionally omit onClose/open from deps.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  const signOut = () => {
    logout();
    onClose();
    navigate('/login', { replace: true });
  };

  const collapseLabel = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
  const isCompact = collapsed && !mobileView;
  const accountInitial = user?.name?.slice(0, 1)?.toUpperCase() || 'E';

  return (
    <aside
      id="app-sidebar"
      ref={asideRef}
      className={`app-sidebar ${open ? 'is-open' : ''} ${isCompact ? 'is-collapsed' : ''}`}
      aria-label={`${roleMeta.label} navigation`}
    >
      <div className="app-sidebar-header">
        <div className="app-sidebar-brand">
          <Brand to={isOrganizer(role) ? '/organizer/dashboard' : '/participant/dashboard'} variant="navbar" />
        </div>
        <div className="app-sidebar-header-actions">
          <button
            type="button"
            className="app-sidebar-icon-btn app-sidebar-collapse-btn"
            onClick={onToggle}
            aria-label={collapseLabel}
            aria-expanded={!collapsed}
            title={collapseLabel}
          >
            {collapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
          </button>
          <button
            type="button"
            className="app-sidebar-icon-btn app-sidebar-close-btn"
            onClick={onClose}
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>
      </div>

      <SidebarTooltip label={`${user?.name || 'Account'} profile`} disabled={!isCompact}>
        <NavLink
          to={profilePath}
          onClick={onClose}
          className={({ isActive }) => `app-sidebar-account ${isActive ? 'is-active' : ''}`}
          aria-label={isCompact ? 'Open profile' : undefined}
        >
          <span className="app-sidebar-avatar" aria-hidden="true">{accountInitial}</span>
          <span className="app-sidebar-account-copy">
            <strong>{user?.name || 'Eventora member'}</strong>
            <span>{roleMeta.workspace}</span>
          </span>
        </NavLink>
      </SidebarTooltip>

      <nav className="app-sidebar-nav" aria-label="Primary">
        {groups.map((group, index) => {
          const groupActive = isGroupActive(location.pathname, group);
          return (
            <section className={`app-sidebar-group ${groupActive ? 'is-active' : ''}`} key={group.id} aria-label={group.label}>
              <p className="app-sidebar-group-label">
                <span>{group.label}</span>
              </p>
              <ul className="app-sidebar-list">
                {group.items.map((item) => (
                  <NavItem key={item.to} item={item} collapsed={isCompact} onNavigate={onClose} />
                ))}
              </ul>
              {index < groups.length - 1 && <div className="app-sidebar-divider" aria-hidden="true" />}
            </section>
          );
        })}
      </nav>

      <div className="app-sidebar-footer">
        {/* Organizers have Profile and Settings in their Event Management group;
            other roles keep the shared footer shortcuts. */}
        {!isOrganizer(role) && <div className="app-sidebar-footer-group">
          <SidebarTooltip label="Profile" disabled={!isCompact}>
            <NavLink
              to={profilePath}
              onClick={onClose}
              className={({ isActive }) => `app-sidebar-link app-sidebar-footer-link ${isActive ? 'is-active' : ''}`}
              aria-label={isCompact ? 'Profile' : undefined}
            >
              <span className="app-sidebar-link-icon" aria-hidden="true"><UserRound size={18} strokeWidth={1.9} /></span>
              <span className="app-sidebar-link-label">Profile</span>
            </NavLink>
          </SidebarTooltip>
          <SidebarTooltip label="Settings" disabled={!isCompact}>
            <NavLink
              to={settingsPath}
              onClick={onClose}
              className={({ isActive }) => `app-sidebar-link app-sidebar-footer-link ${isActive ? 'is-active' : ''}`}
              aria-label={isCompact ? 'Settings' : undefined}
            >
              <span className="app-sidebar-link-icon" aria-hidden="true"><Settings size={18} strokeWidth={1.9} /></span>
              <span className="app-sidebar-link-label">Settings</span>
            </NavLink>
          </SidebarTooltip>
        </div>}
        <SidebarTooltip label="Log out" disabled={!isCompact}>
          <button
            type="button"
            className="app-sidebar-link app-sidebar-footer-link app-sidebar-logout"
            onClick={signOut}
            aria-label={isCompact ? 'Log out' : undefined}
          >
            <span className="app-sidebar-link-icon" aria-hidden="true"><LogOut size={18} strokeWidth={1.9} /></span>
            <span className="app-sidebar-link-label">Log out</span>
          </button>
        </SidebarTooltip>
      </div>
    </aside>
  );
}
