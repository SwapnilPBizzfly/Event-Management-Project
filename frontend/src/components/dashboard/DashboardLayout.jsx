import React, { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import Sidebar from './Sidebar';
import MobileSidebarDrawer from './sidebar/MobileSidebarDrawer';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../context/ThemeContext';
import { getRoleMeta } from '../navigation/navConfig';

export default function DashboardLayout() {
  const { user } = useAuth();
  const { sidebarCollapsed, setSidebarCollapsed } = useTheme();
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const media = window.matchMedia('(max-width: 760px)');
    const onChange = (event) => {
      if (!event.matches) setDrawerOpen(false);
    };
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  const roleMeta = getRoleMeta(user?.role);

  return (
    <div className={`dashboard-layout ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
      <MobileSidebarDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
      <Sidebar
        open={drawerOpen}
        collapsed={sidebarCollapsed}
        onClose={() => setDrawerOpen(false)}
        onToggle={() => setSidebarCollapsed(!sidebarCollapsed)}
      />
      <div className="dashboard-workspace">
        <div className="dashboard-mobile-bar">
          <button
            type="button"
            className="dashboard-mobile-toggle"
            aria-label={drawerOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={drawerOpen}
            aria-controls="app-sidebar"
            onClick={() => setDrawerOpen((value) => !value)}
          >
            {drawerOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          <div className="dashboard-mobile-bar-copy">
            <span className="dashboard-mobile-bar-title">{roleMeta.workspace}</span>
          </div>
        </div>
        <Outlet />
      </div>
    </div>
  );
}
