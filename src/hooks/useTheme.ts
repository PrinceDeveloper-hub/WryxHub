import { useCallback, useEffect, useState } from 'react';
import { resolveInitialTheme, type ThemeMode } from '../utils/galleryLogic';

const THEME_KEY = 'wryxhub-theme';

export function useTheme() {
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    if (typeof document === 'undefined') return 'dark';
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(THEME_KEY);
    } catch {
      saved = null;
    }
    if (saved === 'light' || saved === 'dark') {
      return resolveInitialTheme(saved);
    }
    return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
  });

  useEffect(() => {
    const root = document.documentElement;
    const isDark = theme === 'dark';
    root.classList.toggle('dark', isDark);
    root.dataset.theme = theme;
    root.style.colorScheme = theme;
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore storage errors
    }
    // Keep the other theme key in step so a reload starts in the same mode.
    try {
      localStorage.setItem('freebuff-theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState(next);
  }, []);

  return { theme, isDark: theme === 'dark', setTheme };
}
