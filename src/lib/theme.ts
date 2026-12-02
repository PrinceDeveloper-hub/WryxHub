import { useSyncExternalStore } from "react";

export type Theme = "light" | "dark";

const STORAGE_KEY = "wryxhub.theme";
const DARK_BG = "#080f1e";
const LIGHT_BG = "#ffffff";

let current: Theme = "light";
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function readStored(): Theme | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === "light" || value === "dark" ? value : null;
  } catch {
    return null;
  }
}

function persist(theme: Theme) {
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    /* storage can be unavailable in private mode */
  }
}

function systemTheme(): Theme {
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function apply(theme: Theme) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", theme === "dark" ? DARK_BG : LIGHT_BG);
}

function set(theme: Theme, remember: boolean) {
  current = theme;
  apply(theme);
  if (remember) persist(theme);
  emit();
}

export function toggleTheme() {
  set(current === "dark" ? "light" : "dark", true);
}

/** Apply the saved theme, or the system theme until the visitor picks one. */
export function initTheme() {
  const stored = readStored();
  set(stored ?? systemTheme(), stored !== null);

  window
    .matchMedia?.("(prefers-color-scheme: dark)")
    .addEventListener("change", (event) => {
      if (readStored() === null) set(event.matches ? "dark" : "light", false);
    });

  // Keep other open tabs in step when the theme is changed in one of them.
  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY) return;
    set(
      event.newValue === "light" || event.newValue === "dark"
        ? event.newValue
        : systemTheme(),
      false,
    );
  });
}

export function useTheme(): Theme {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => current,
    () => "light" as Theme,
  );
}
