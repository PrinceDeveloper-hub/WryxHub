import { useCallback, useEffect, useState } from 'react';
import { resolveInitialTheme, type ThemeMode } from '../utils/galleryLogic';

const THEME_KEY = 'wryxhub-theme';
const THEME_EVENT = 'wryxhub-theme-change';

function applyThemeToDom(theme: ThemeMode) {
  const root = document.documentElement;
  const isDark = theme === 'dark';
  root.classList.toggle('dark', isDark);
  root.setAttribute('data-theme', theme);
  root.style.colorScheme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', isDark ? '#090D12' : '#F4F6F9');
  }
}

export function useTheme() {
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    if (typeof document === 'undefined') return 'light';
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(THEME_KEY) || localStorage.getItem('freebuff-theme');
    } catch {
      saved = null;
    }
    if (saved === 'light' || saved === 'dark') {
      return resolveInitialTheme(saved);
    }
    return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
  });

  useEffect(() => {
    applyThemeToDom(theme);
    try {
      localStorage.setItem(THEME_KEY, theme);
      localStorage.setItem('freebuff-theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  // Keep multiple useTheme() consumers (e.g. ThemeTogglePill + ClerkProvider) in sync.
  useEffect(() => {
    const onThemeChange = (event: Event) => {
      const next = (event as CustomEvent<ThemeMode>).detail;
      if (next === 'light' || next === 'dark') {
        setThemeState((current) => (current === next ? current : next));
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === THEME_KEY || event.key === 'freebuff-theme') {
        if (event.newValue === 'light' || event.newValue === 'dark') {
          setThemeState(event.newValue);
        }
      }
    };
    window.addEventListener(THEME_EVENT, onThemeChange);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(THEME_EVENT, onThemeChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const setTheme = useCallback((next: ThemeMode) => {
    applyThemeToDom(next);
    try {
      localStorage.setItem(THEME_KEY, next);
      localStorage.setItem('freebuff-theme', next);
    } catch {
      // ignore storage errors
    }
    setThemeState(next);
    window.dispatchEvent(new CustomEvent<ThemeMode>(THEME_EVENT, { detail: next }));
  }, []);

  return { theme, isDark: theme === 'dark', setTheme };
}
