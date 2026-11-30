import React, { useCallback, useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import MobileSidebarDrawer from './sidebar/MobileSidebarDrawer';
import { useTheme } from '../../context/ThemeContext';

export default function DashboardLayout() {
  const {
    sidebarCollapsed,
    setSidebarCollapsed,
    sidebarDrawerOpen,
    setSidebarDrawerOpen,
  } = useTheme();

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const media = window.matchMedia('(max-width: 760px)');
    const onChange = (event) => {
      if (!event.matches) setSidebarDrawerOpen(false);
    };
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [setSidebarDrawerOpen]);

  const closeDrawer = useCallback(() => setSidebarDrawerOpen(false), [setSidebarDrawerOpen]);
  const toggleSidebar = useCallback(
    () => setSidebarCollapsed(!sidebarCollapsed),
    [setSidebarCollapsed, sidebarCollapsed],
  );

  return (
    <div className={`dashboard-layout ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
      <MobileSidebarDrawer open={sidebarDrawerOpen} onClose={closeDrawer} />
      <Sidebar
        open={sidebarDrawerOpen}
        collapsed={sidebarCollapsed}
        onClose={closeDrawer}
        onToggle={toggleSidebar}
      />
      <div className="dashboard-workspace">
        <Outlet />
      </div>
    </div>
  );
}
