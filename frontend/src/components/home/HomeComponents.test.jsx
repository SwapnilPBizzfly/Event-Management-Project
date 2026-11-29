// @vitest-environment jsdom
import React from 'react';
import { describe, expect, it, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../../context/AuthContext';
import { ThemeProvider } from '../../context/ThemeContext';
import HeroSection from './HeroSection';
import PublicNavbar from './PublicNavbar';

function renderWithProviders(ui, path = '/') {
  return render(
    <AuthProvider>
      <ThemeProvider>
        <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
      </ThemeProvider>
    </AuthProvider>,
  );
}

describe('Eventora public homepage', () => {
  beforeEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.theme;
  });

  it('renders the hero copy, invitation illustration, social proof, and real CTA routes', () => {
    renderWithProviders(<HeroSection />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Discover Events.');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Connect.');
    expect(screen.getByText(/Good things happen/)).toBeTruthy();
    expect(screen.getByText(/The good/)).toBeTruthy();
    expect(screen.getByRole('link', { name: /Explore events/ }).getAttribute('href')).toBe('/events');
    expect(screen.getByRole('link', { name: /Create your free account/ }).getAttribute('href')).toBe('/register');
  });

  it('renders public navigation links and persists the theme toggle locally', () => {
    renderWithProviders(<PublicNavbar />);
    expect(screen.getByRole('link', { name: 'Home' }).getAttribute('href')).toBe('/');
    expect(screen.getByRole('link', { name: 'Browse Events' }).getAttribute('href')).toBe('/events');
    expect(screen.getByRole('link', { name: 'Log In' }).getAttribute('href')).toBe('/login');
    expect(screen.getByRole('link', { name: /Get Started/ }).getAttribute('href')).toBe('/register');

    const toggle = screen.getByRole('button', { name: /Switch to dark mode/ });
    fireEvent.click(toggle);
    expect(screen.getByRole('button', { name: /Switch to light mode/ })).toBeTruthy();
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('gather-theme')).toBe('dark');
  });

  it('opens and closes the mobile navigation', () => {
    renderWithProviders(<PublicNavbar />);
    const trigger = screen.getByRole('button', { name: /Open navigation menu/ });
    fireEvent.click(trigger);
    expect(screen.getByRole('button', { name: /Close navigation menu/ })).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Mobile navigation' }).getAttribute('aria-hidden')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: /Close navigation menu/ }));
    expect(document.getElementById('public-mobile-menu').getAttribute('aria-hidden')).toBe('true');
  });
});
