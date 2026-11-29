import React, { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { ArrowRight, Menu, X } from 'lucide-react';
import { ThemeToggle } from '../common/ui';

export default function MobileNavigation({ theme, onToggleTheme, saving = false }) {
  const [open, setOpen] = useState(false);
  const container = useRef(null);
  const trigger = useRef(null);
  const firstLink = useRef(null);
  const wasOpen = useRef(false);
  const location = useLocation();

  useEffect(() => { setOpen(false); }, [location.pathname]);

  useEffect(() => {
    if (open) firstLink.current?.focus();
    else if (wasOpen.current) trigger.current?.focus();
    wasOpen.current = open;
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => { if (event.key === 'Escape') setOpen(false); };
    const onPointerDown = (event) => {
      if (container.current && !container.current.contains(event.target)) setOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  return <div className="public-mobile-nav" ref={container}>
    <button
      ref={trigger}
      type="button"
      className="public-mobile-trigger"
      aria-label={open ? 'Close navigation menu' : 'Open navigation menu'}
      aria-expanded={open}
      aria-controls="public-mobile-menu"
      onClick={() => setOpen((value) => !value)}
    >
      {open ? <X size={21} /> : <Menu size={21} />}
    </button>
    <nav
      id="public-mobile-menu"
      className={`public-mobile-menu ${open ? 'is-open' : ''}`}
      aria-label="Mobile navigation"
      aria-hidden={!open}
    >
      <NavLink ref={firstLink} to="/" end tabIndex={open ? 0 : -1}>Home</NavLink>
      <NavLink to="/events" tabIndex={open ? 0 : -1}>Browse Events</NavLink>
      <div className="public-mobile-menu-row">
        <span>Appearance</span>
        <ThemeToggle
          theme={theme}
          onToggle={onToggleTheme}
          className="public-theme-toggle"
          disabled={saving}
          tabIndex={open ? 0 : -1}
        />
      </div>
      <NavLink to="/login" className="public-mobile-login" tabIndex={open ? 0 : -1}>Log In</NavLink>
      <NavLink to="/register" className="public-mobile-cta" tabIndex={open ? 0 : -1}>
        Get Started <ArrowRight size={16} />
      </NavLink>
    </nav>
  </div>;
}
