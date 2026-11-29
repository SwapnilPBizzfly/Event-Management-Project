import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { api } from '../services/api';

const ThemeContext = createContext(null);
const STORAGE_KEY = 'gather-theme';
const SYNC_PREFIX = 'gather-theme-synced:';

function storedTheme() {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function safeStoredTheme() {
  try { return localStorage.getItem(STORAGE_KEY); } catch { return null; }
}

function hasToken() {
  try { return Boolean(localStorage.getItem('token')); } catch { return false; }
}

function syncMarker(userId) {
  try { return localStorage.getItem(`${SYNC_PREFIX}${userId}`) === '1'; } catch { return false; }
}

function markSynced(userId) {
  try { localStorage.setItem(`${SYNC_PREFIX}${userId}`, '1'); } catch { /* Storage can be blocked. */ }
}

export function ThemeProvider({ children }) {
  const { user } = useAuth();
  const [theme, setThemeState] = useState(storedTheme);
  const [saving, setSaving] = useState(false);
  const themeRef = useRef(theme);
  const savingRef = useRef(false);
  const initialized = useRef(false);
  const transitionTimer = useRef(null);
  const requestVersion = useRef(0);

  useEffect(() => { themeRef.current = theme; }, [theme]);

  useLayoutEffect(() => {
    const root = document.documentElement;
    const previous = root.dataset.theme;
    root.dataset.theme = theme;
    root.style.colorScheme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#171512' : '#FFFCF2');

    if (initialized.current && previous !== theme) {
      root.classList.add('theme-switching');
      if (transitionTimer.current) clearTimeout(transitionTimer.current);
      transitionTimer.current = setTimeout(() => root.classList.remove('theme-switching'), 220);
    }
    initialized.current = true;

    try { localStorage.setItem(STORAGE_KEY, theme); } catch { /* Browsers can block storage. */ }
  }, [theme]);

  useEffect(() => () => {
    if (transitionTimer.current) clearTimeout(transitionTimer.current);
    document.documentElement.classList.remove('theme-switching');
  }, []);

  // Keep other tabs in sync without re-reading the server preference.
  useEffect(() => {
    const onStorage = (event) => {
      if (event.key !== STORAGE_KEY || !event.newValue) return;
      const value = event.newValue === 'dark' ? 'dark' : 'light';
      requestVersion.current += 1;
      themeRef.current = value;
      setThemeState(value);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // The server preference wins once per signed-in user, but a locally chosen
  // dark theme is pushed once if the server still holds its default light value.
  useEffect(() => {
    if (!user || !hasToken()) return undefined;
    const userId = user.id;
    const version = ++requestVersion.current;
    let active = true;

    api.get('/settings/preferences')
      .then(async (response) => {
        let value = response.data?.data?.theme;
        if (value !== 'light' && value !== 'dark') return;

        if (!syncMarker(userId) && value === 'light' && safeStoredTheme() === 'dark') {
          try {
            await api.put('/settings/preferences', { theme: 'dark' });
            value = 'dark';
          } catch { /* Keep the server's value when the write fails. */ }
        }
        markSynced(userId);

        if (active && version === requestVersion.current) {
          themeRef.current = value;
          setThemeState(value);
        }
      })
      .catch(() => { /* Keep the locally saved theme when preferences cannot load. */ });

    return () => { active = false; };
  }, [user?.id]);

  const syncTheme = useCallback((value) => {
    if (value !== 'light' && value !== 'dark') return;
    requestVersion.current += 1;
    themeRef.current = value;
    setThemeState(value);
  }, []);

  const toggleTheme = useCallback(async () => {
    if (savingRef.current) return themeRef.current;
    savingRef.current = true;
    setSaving(true);
    const previous = themeRef.current;
    const next = previous === 'dark' ? 'light' : 'dark';
    requestVersion.current += 1;
    themeRef.current = next;
    setThemeState(next);
    if (user?.id) markSynced(user.id);
    try {
      if (user && hasToken()) {
        await api.put('/settings/preferences', { theme: next });
      }
      return next;
    } catch (error) {
      themeRef.current = previous;
      setThemeState(previous);
      throw error;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }, [user]);

  return <ThemeContext.Provider value={{ theme, toggleTheme, syncTheme, saving }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useTheme must be used inside ThemeProvider');
  return value;
}
