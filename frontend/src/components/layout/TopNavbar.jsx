import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import Brand from '../common/Brand';
import { useTheme } from '../../context/ThemeContext';
import GlobalSearch from '../common/GlobalSearch';
import ProfileDropdown from '../common/ProfileDropdown';
import { ThemeToggle } from '../common/ui';
import NotificationBell from '../notifications/NotificationBell';
import { isOrganizer } from '../../utils/roles';

export default function TopNavbar() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme, saving, sidebarDrawerOpen, setSidebarDrawerOpen } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchOpen, setSearchOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [themeError, setThemeError] = useState('');

  const organizer = isOrganizer(user?.role);
  const roleLabel = organizer ? 'Organizer' : 'Participant';
  const dashboardPath = organizer ? '/organizer/dashboard' : '/participant/dashboard';

  useEffect(() => {
    setSearchOpen(false);
    setProfileOpen(false);
  }, [location.pathname]);

  async function changeTheme() {
    setThemeError('');
    try { await toggleTheme(); } catch (error) { setThemeError(error.message); }
  }

  function signOut() {
    logout();
    setProfileOpen(false);
    navigate('/login', { replace: true });
  }

  return <header className={`nav ${searchOpen ? 'search-mobile-open' : ''}`}>
    <Brand to={dashboardPath}/>
    <GlobalSearch user={user} open={searchOpen} onOpenChange={setSearchOpen}/>
    <button
      type="button"
      className="menu-toggle dashboard-drawer-toggle"
      onClick={() => setSidebarDrawerOpen((value) => !value)}
      aria-label={sidebarDrawerOpen ? 'Close navigation menu' : 'Open navigation menu'}
      aria-expanded={sidebarDrawerOpen}
      aria-controls="app-sidebar"
    >
      {sidebarDrawerOpen ? <X/> : <Menu/>}
    </button>
    <nav className="nav-links nav-links-authenticated">
      {/* Page navigation lives in the role-specific sidebar; the shared top bar
          keeps only global utilities (search, alerts, theme, account). */}
      <NotificationBell user={user} onOpen={() => { setSearchOpen(false); setProfileOpen(false); }}/>
      <ThemeToggle theme={theme} onToggle={changeTheme} disabled={saving}/>
      <ProfileDropdown user={user} roleLabel={roleLabel} open={profileOpen} onOpenChange={setProfileOpen} onSignOut={signOut}/>
    </nav>
    {themeError && <span className="theme-error" role="status">{themeError}</span>}
  </header>;
}
