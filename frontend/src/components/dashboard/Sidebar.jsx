import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { getNavigationForRole, getRoleMeta } from '../navigation/navConfig';
import SidebarHeader from './sidebar/SidebarHeader';
import SidebarNavigation from './sidebar/SidebarNavigation';
import SidebarFooter from './sidebar/SidebarFooter';

export default function Sidebar({ open = false, collapsed = false, onClose = () => {}, onToggle = () => {} }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileView, setMobileView] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 760px)').matches,
  );

  const role = user?.role || 'PARTICIPANT';
  const groups = useMemo(() => getNavigationForRole(role), [role]);
  const roleMeta = getRoleMeta(role);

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
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open, mobileView]);

  useEffect(() => {
    if (open) onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  const isCompact = collapsed && !mobileView;
  const isDrawer = mobileView && open;

  const signOut = () => {
    logout();
    onClose();
    navigate('/login', { replace: true });
  };

  return (
    <aside
      id="app-sidebar"
      className={`app-sidebar ${open ? 'is-open' : ''} ${isCompact ? 'is-collapsed' : ''}`}
      aria-label={`${roleMeta.label} navigation`}
      aria-hidden={mobileView && !open ? 'true' : undefined}
      role={isDrawer ? 'dialog' : undefined}
      aria-modal={isDrawer ? 'true' : undefined}
    >
      <SidebarHeader
        collapsed={isCompact}
        onToggle={onToggle}
        onClose={onClose}
      />

      <SidebarNavigation
        groups={groups}
        collapsed={isCompact}
        onNavigate={onClose}
        locationPathname={location.pathname}
      />

      <SidebarFooter
        role={role}
        collapsed={isCompact}
        onNavigate={onClose}
        onLogout={signOut}
        locationPathname={location.pathname}
      />
    </aside>
  );
}
