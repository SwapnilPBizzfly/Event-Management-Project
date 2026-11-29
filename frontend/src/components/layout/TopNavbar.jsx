import React, { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import Brand from '../common/Brand';
import { useTheme } from '../../context/ThemeContext';
import GlobalSearch from '../common/GlobalSearch';
import ProfileDropdown from '../common/ProfileDropdown';
import { ThemeToggle } from '../common/ui';
import NotificationBell from '../notifications/NotificationBell';

export default function TopNavbar() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme, saving } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [themeError, setThemeError] = useState('');
  const menuRef = useRef(null);
  const triggerRef = useRef(null);
  const firstLinkRef = useRef(null);

  const superAdmin = user?.role === 'SUPER_ADMIN';
  const organizer = user?.role === 'ADMIN';
  const roleLabel = superAdmin ? 'Super admin' : organizer ? 'Organizer' : user?.role === 'PARTICIPANT' ? 'Participant' : user?.role || '';
  const dashboardPath = superAdmin ? '/admin/dashboard' : organizer ? '/organizer/dashboard' : '/participant/dashboard';

  useEffect(() => {
    setSearchOpen(false);
    setProfileOpen(false);
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    firstLinkRef.current?.focus();
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setMobileOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onPointerDown = (event) => {
      if (!menuRef.current?.contains(event.target) && !triggerRef.current?.contains(event.target)) {
        setMobileOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [mobileOpen]);

  async function changeTheme() {
    setThemeError('');
    try { await toggleTheme(); } catch (error) { setThemeError(error.message); }
  }

  function signOut() {
    logout();
    setProfileOpen(false);
    setMobileOpen(false);
    navigate('/login', { replace: true });
  }

  return <header className={`nav ${searchOpen ? 'search-mobile-open' : ''}`}>
    <Brand to={dashboardPath}/>
    <GlobalSearch user={user} open={searchOpen} onOpenChange={setSearchOpen}/>
    <button
      ref={triggerRef}
      className="menu-toggle"
      onClick={() => setMobileOpen((value) => !value)}
      aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
      aria-expanded={mobileOpen}
      aria-controls="auth-mobile-menu"
    >
      {mobileOpen ? <X/> : <Menu/>}
    </button>
    <nav ref={menuRef} id="auth-mobile-menu" className={`nav-links nav-links-authenticated ${mobileOpen ? 'open' : ''}`}>
      <NavLink ref={firstLinkRef} to={dashboardPath} end onClick={() => setMobileOpen(false)}>Dashboard</NavLink>
      <NavLink to={superAdmin ? '/admin/events' : organizer ? '/organizer/events' : '/participant/events'} onClick={() => setMobileOpen(false)}>Events</NavLink>
      <NotificationBell user={user} onOpen={() => { setSearchOpen(false); setProfileOpen(false); }}/>
      <ThemeToggle theme={theme} onToggle={changeTheme} disabled={saving}/>
      <ProfileDropdown user={user} roleLabel={roleLabel} open={profileOpen} onOpenChange={setProfileOpen} onSignOut={signOut}/>
    </nav>
    {themeError && <span className="theme-error" role="status">{themeError}</span>}
  </header>;
}
