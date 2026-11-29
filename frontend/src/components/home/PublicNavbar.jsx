import React, { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import Brand from '../common/Brand';
import { ThemeToggle } from '../common/ui';
import MobileNavigation from './MobileNavigation';

export default function PublicNavbar() {
  const { theme, toggleTheme, saving } = useTheme();
  const [themeError, setThemeError] = useState('');

  async function changeTheme() {
    setThemeError('');
    try { await toggleTheme(); } catch (error) { setThemeError(error.message); }
  }

  return <header className="public-nav">
    <div className="public-nav-inner">
      <Brand variant="public" to="/"/>

      <nav className="public-nav-links" aria-label="Main navigation">
        <NavLink to="/" end>Home</NavLink>
        <NavLink to="/events">Browse Events</NavLink>
        <ThemeToggle theme={theme} onToggle={changeTheme} className="public-theme-toggle" disabled={saving} />
        <Link to="/login" className="public-login">Log In</Link>
        <Link to="/register" className="public-cta">Get Started <ArrowRight size={16} /></Link>
      </nav>

      <MobileNavigation theme={theme} onToggleTheme={changeTheme} saving={saving} />
    </div>
    {themeError && <p className="public-nav-theme-error" role="status">{themeError}</p>}
  </header>;
}
