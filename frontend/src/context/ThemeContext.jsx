import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { api } from '../services/api';
import { SIDEBAR_STORAGE_KEY } from '../components/navigation/navConfig';
import { formatDate } from '../utils/profileSettings';

const ThemeContext = createContext(null);
const STORAGE_KEY = 'gather-theme';
const SYNC_PREFIX = 'gather-theme-synced:';
const VALID_THEMES = ['light', 'dark', 'system'];
const ACCOUNT_PREFERENCE_FIELDS = ['language', 'timezone', 'dateFormat', 'timeFormat', 'currency', 'sidebarCollapsed'];
const DEFAULT_ACCOUNT_PREFERENCES = {
  language: 'en', timezone: 'UTC', dateFormat: 'DD/MM/YYYY', timeFormat: '24h',
  currency: 'INR', sidebarCollapsed: false,
};
const LOCALES = { en: 'en-IN', hi: 'hi-IN', mr: 'mr-IN' };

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

function sidebarScopedStorageKey(userId) {
  return userId ? `${SIDEBAR_STORAGE_KEY}:${userId}` : SIDEBAR_STORAGE_KEY;
}

function storedSidebarCollapsed(userId) {
  try {
    const scoped = userId ? localStorage.getItem(sidebarScopedStorageKey(userId)) : null;
    if (scoped !== null) return scoped === '1';
    return localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function persistSidebarCollapsed(userId, collapsed) {
  const value = collapsed ? '1' : '0';
  try {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, value);
    if (userId) localStorage.setItem(sidebarScopedStorageKey(userId), value);
  } catch { /* Storage can be blocked. */ }
}

function accountPreferencesFrom(payload = {}) {
  const next = { ...DEFAULT_ACCOUNT_PREFERENCES };
  for (const field of ACCOUNT_PREFERENCE_FIELDS) {
    if (payload[field] !== undefined && payload[field] !== null) next[field] = payload[field];
  }
  return next;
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
  const [preferences, setPreferences] = useState(DEFAULT_ACCOUNT_PREFERENCES);
  const [sidebarCollapsed, setSidebarCollapsedState] = useState(() => storedSidebarCollapsed(user?.id));
  const [sidebarDrawerOpen, setSidebarDrawerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const choiceRef = useRef(choice);
  const savingRef = useRef(false);
  const initialized = useRef(false);
  const transitionTimer = useRef(null);
  const requestVersion = useRef(0);
  const sidebarUserIdRef = useRef(user?.id);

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

  // The canonical key keeps existing settings/tests working; the scoped key
  // prevents one account's collapse preference leaking into another role/account.
  useLayoutEffect(() => {
    if (sidebarUserIdRef.current !== user?.id) {
      sidebarUserIdRef.current = user?.id;
      let scoped = null;
      try {
        scoped = user?.id ? localStorage.getItem(sidebarScopedStorageKey(user.id)) : null;
      } catch { /* Storage can be blocked. */ }
      if (scoped !== null) setSidebarCollapsedState(scoped === '1');
      return;
    }
    persistSidebarCollapsed(user?.id, sidebarCollapsed);
  }, [sidebarCollapsed, user?.id]);

  useEffect(() => {
    setSidebarDrawerOpen(false);
  }, [user?.id]);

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
        const payload = response.data?.data || {};
        setPreferences(accountPreferencesFrom(payload));
        if (typeof payload.sidebarCollapsed === 'boolean') {
          setSidebarCollapsedState(payload.sidebarCollapsed);
        }
        let value = payload.theme;
        if (!VALID_THEMES.includes(value)) return;

        if (typeof payload.compactLayout === 'boolean') {
          setCompact(payload.compactLayout);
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

  const syncPreferences = useCallback((updated = {}) => {
    if (!updated || typeof updated !== 'object') return;
    setPreferences((current) => ({ ...current, ...accountPreferencesFrom({ ...current, ...updated }) }));
    if (VALID_THEMES.includes(updated.theme)) syncTheme(updated.theme);
    if (typeof updated.compactLayout === 'boolean') syncCompact(updated.compactLayout);
    if (typeof updated.sidebarCollapsed === 'boolean') setSidebarCollapsedState(updated.sidebarCollapsed);
  }, [syncTheme, syncCompact]);

  const setSidebarCollapsed = useCallback((value) => {
    const next = Boolean(value);
    setSidebarCollapsedState(next);
    if (user && hasToken()) {
      api.put('/settings/preferences', { sidebarCollapsed: next }).catch(() => {});
    }
  }, [user]);

  const locale = LOCALES[preferences.language] || LOCALES.en;
  const dateStyle = preferences.dateFormat || DEFAULT_ACCOUNT_PREFERENCES.dateFormat;
  const timeZone = preferences.timezone || DEFAULT_ACCOUNT_PREFERENCES.timezone;

  const formatDateValue = useCallback((value) => formatDate(value, dateStyle, timeZone), [dateStyle, timeZone]);
  const formatTime = useCallback((value) => {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat(locale, {
      hour: '2-digit', minute: '2-digit', hour12: preferences.timeFormat === '12h', timeZone,
    }).format(date);
  }, [locale, preferences.timeFormat, timeZone]);
  const formatDateTime = useCallback((value) => {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return `${formatDateValue(value)} · ${formatTime(value)}`;
  }, [formatDateValue, formatTime]);
  const formatActivityTimestamp = useCallback((value) => {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    const exactTime = new Intl.DateTimeFormat(locale, {
      hour: '2-digit', minute: '2-digit', second: '2-digit',
      hour12: preferences.timeFormat === '12h', timeZone,
    }).format(date);
    return `${formatDateValue(value)} · ${exactTime}`;
  }, [formatDateValue, locale, preferences.timeFormat, timeZone]);
  const formatDateParts = useCallback((value) => {
    if (!value) return { day: '—', month: '' };
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return { day: '—', month: '' };
    const parts = new Intl.DateTimeFormat(locale, {
      day: '2-digit', month: 'short', timeZone,
    }).formatToParts(date).reduce((result, part) => ({ ...result, [part.type]: part.value }), {});
    return { day: parts.day || '—', month: (parts.month || '').toUpperCase() };
  }, [locale, timeZone]);
  // Accepts either a currency code or an Intl options object. Older callers
  // pass `{ minimumFractionDigits, maximumFractionDigits }` in the second
  // argument; treating that as a currency code crashes Intl.NumberFormat.
  const formatCurrency = useCallback((value, currencyOrOptions) => {
    const options = currencyOrOptions && typeof currencyOrOptions === 'object' ? currencyOrOptions : {};
    const code = (typeof currencyOrOptions === 'string' && currencyOrOptions)
      || preferences.currency || DEFAULT_ACCOUNT_PREFERENCES.currency;
    return new Intl.NumberFormat(locale, {
      style: 'currency', currency: code, maximumFractionDigits: 2, ...options,
    }).format(Number(value) || 0);
  }, [locale, preferences.currency]);

  return <ThemeContext.Provider value={{
    theme, choice, compact, saving, preferences,
    sidebarCollapsed, setSidebarCollapsed,
    sidebarDrawerOpen, setSidebarDrawerOpen,
    toggleTheme, syncTheme, syncCompact, syncPreferences,
    locale, timeZone,
    formatDate: formatDateValue, formatTime, formatDateTime, formatActivityTimestamp, formatDateParts, formatCurrency,
  }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useTheme must be used inside ThemeProvider');
  return value;
}
