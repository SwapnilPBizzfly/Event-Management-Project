import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { api } from '../services/api';

const ThemeContext = createContext(null);
const STORAGE_KEY = 'gather-theme';
const SYNC_PREFIX = 'gather-theme-synced:';
const VALID_THEMES = ['light', 'dark', 'system'];

function storedTheme() {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return VALID_THEMES.includes(value) ? value : 'light';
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

function prefersDark() {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)').matches
    : false;
}

// The stored preference may be `system`; the DOM always receives a concrete
// light/dark value so existing components keep working unchanged.
function resolveTheme(choice) {
  if (choice === 'system') return prefersDark() ? 'dark' : 'light';
  return choice === 'dark' ? 'dark' : 'light';
}

export function ThemeProvider({ children }) {
  const { user } = useAuth();
  const [choice, setChoice] = useState(storedTheme);
  const [theme, setThemeState] = useState(() => resolveTheme(storedTheme()));
  const [compact, setCompact] = useState(false);
  const [saving, setSaving] = useState(false);
  const choiceRef = useRef(choice);
  const savingRef = useRef(false);
  const initialized = useRef(false);
  const transitionTimer = useRef(null);
  const requestVersion = useRef(0);

  useEffect(() => { choiceRef.current = choice; }, [choice]);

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

    try { localStorage.setItem(STORAGE_KEY, choice); } catch { /* Browsers can block storage. */ }
  }, [theme, choice]);

  useLayoutEffect(() => {
    document.documentElement.classList.toggle('compact-layout', compact);
  }, [compact]);

  // Follow the operating system while the user's choice is `system`.
  useEffect(() => {
    if (choice !== 'system' || typeof window.matchMedia !== 'function') return undefined;
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => setThemeState(resolveTheme('system'));
    query.addEventListener?.('change', onChange);
    return () => query.removeEventListener?.('change', onChange);
  }, [choice]);

  useEffect(() => () => {
    if (transitionTimer.current) clearTimeout(transitionTimer.current);
    document.documentElement.classList.remove('theme-switching');
    document.documentElement.classList.remove('compact-layout');
  }, []);

  // Keep other tabs in sync without re-reading the server preference.
  useEffect(() => {
    const onStorage = (event) => {
      if (event.key !== STORAGE_KEY || !event.newValue) return;
      const value = VALID_THEMES.includes(event.newValue) ? event.newValue : 'light';
      requestVersion.current += 1;
      choiceRef.current = value;
      setChoice(value);
      setThemeState(resolveTheme(value));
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
        const preferences = response.data?.data || {};
        let value = preferences.theme;
        if (!VALID_THEMES.includes(value)) return;

        if (typeof preferences.compactLayout === 'boolean') {
          setCompact(preferences.compactLayout);
        }

        if (!syncMarker(userId) && value === 'light' && safeStoredTheme() === 'dark') {
          try {
            await api.put('/settings/preferences', { theme: 'dark' });
            value = 'dark';
          } catch { /* Keep the server's value when the write fails. */ }
        }
        markSynced(userId);

        if (active && version === requestVersion.current) {
          choiceRef.current = value;
          setChoice(value);
          setThemeState(resolveTheme(value));
        }
      })
      .catch(() => { /* Keep the locally saved theme when preferences cannot load. */ });

    return () => { active = false; };
  }, [user?.id]);

  const syncTheme = useCallback((value) => {
    if (!VALID_THEMES.includes(value)) return;
    requestVersion.current += 1;
    choiceRef.current = value;
    setChoice(value);
    setThemeState(resolveTheme(value));
  }, []);

  const syncCompact = useCallback((value) => setCompact(Boolean(value)), []);

  const toggleTheme = useCallback(async () => {
    if (savingRef.current) return theme;
    savingRef.current = true;
    setSaving(true);
    const previous = choiceRef.current;
    const next = theme === 'dark' ? 'light' : 'dark';
    requestVersion.current += 1;
    choiceRef.current = next;
    setChoice(next);
    setThemeState(next);
    if (user?.id) markSynced(user.id);
    try {
      if (user && hasToken()) {
        await api.put('/settings/preferences', { theme: next });
      }
      return next;
    } catch (error) {
      choiceRef.current = previous;
      setChoice(previous);
      setThemeState(resolveTheme(previous));
      throw error;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }, [theme, user]);

  return <ThemeContext.Provider value={{ theme, choice, compact, toggleTheme, syncTheme, syncCompact, saving }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useTheme must be used inside ThemeProvider');
  return value;
}
