import React, { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { Activity, BarChart3, CalendarDays, ChevronLeft, ChevronRight, ClipboardList, CreditCard, LayoutDashboard, LogOut, Menu, Settings, Tags, Users, X } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import '../../styles/admin.css';

const links = [
  { to: '/admin/dashboard', label: 'Overview', icon: LayoutDashboard },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/organizers', label: 'Organizers', icon: Users },
  { to: '/admin/organizer-applications', label: 'Approvals', icon: ClipboardList },
  { to: '/admin/participants', label: 'Participants', icon: Users },
  { to: '/admin/events', label: 'Events', icon: CalendarDays },
  { to: '/admin/categories', label: 'Categories', icon: Tags },
  { to: '/admin/registrations', label: 'Registrations', icon: ClipboardList },
  { to: '/admin/payments', label: 'Payments & refunds', icon: CreditCard },
  { to: '/admin/reports', label: 'Reports & analytics', icon: BarChart3 },
  { to: '/admin/activity', label: 'Activity logs', icon: Activity },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
];

export default function AdminLayout() {
  const [collapsed, setCollapsed] = useState(false); const [mobileOpen, setMobileOpen] = useState(false);
  const { user, logout } = useAuth(); const location = useLocation();
  const title = links.find((link) => location.pathname === link.to)?.label || 'Overview';
  return <div className={`admin-shell ${collapsed ? 'is-collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}>
    <aside className="admin-sidebar"><div className="admin-brand"><span className="admin-brand-mark">E.</span><span className="admin-brand-name">Eventora<span>.</span><small>ADMIN CONSOLE</small></span><button className="admin-mobile-close" onClick={() => setMobileOpen(false)} aria-label="Close navigation"><X size={18}/></button></div>
      <div className="admin-nav-caption">WORKSPACE</div><nav>{links.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} onClick={() => setMobileOpen(false)} className={({ isActive }) => `admin-nav-link ${isActive ? 'active' : ''}`}><Icon size={18}/><span>{label}</span></NavLink>)}</nav>
      <div className="admin-sidebar-bottom"><div className="admin-profile-mini"><span>{user?.name?.slice(0, 1)?.toUpperCase()}</span><div><strong>{user?.name}</strong><small>Super administrator</small></div></div><button onClick={logout} className="admin-logout"><LogOut size={17}/><span>Sign out</span></button></div>
      <button className="admin-collapse" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>{collapsed ? <ChevronRight size={16}/> : <ChevronLeft size={16}/>}</button>
    </aside>
    {mobileOpen && <button className="admin-scrim" onClick={() => setMobileOpen(false)} aria-label="Close menu"/>}
    <main className="admin-main"><header className="admin-topbar"><button className="admin-menu-toggle" onClick={() => setMobileOpen(true)} aria-label="Open menu"><Menu/></button><div className="admin-breadcrumb">Platform administration <span>/</span> <strong>{title}</strong></div><div className="admin-top-user"><span className="admin-online-dot"/> Platform secure <span className="admin-top-avatar">{user?.name?.slice(0, 1)?.toUpperCase()}</span></div></header><div className="admin-content"><Outlet/></div></main>
  </div>;
}
