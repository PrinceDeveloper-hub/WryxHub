import { useSyncExternalStore } from "react";

/**
 * One theme system for the whole site.
 *
 * `choice` is what the visitor picked ("light", "dark" or "system") and is
 * persisted. `theme` is the resolved palette that the UI renders.
 */

export type Theme = "light" | "dark";
export type ThemeChoice = Theme | "system";

const STORAGE_KEY = "wryxhub.theme";
const DARK_BG = "#080f20";
const LIGHT_BG = "#ffffff";

let choice: ThemeChoice = "system";
let current: Theme = "light";
let loaded = false;

const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function readStored(): ThemeChoice {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    if (value === "light" || value === "dark") return value;
  } catch {
    /* storage can be unavailable in private mode */
  }
  return "system";
}

function persist(next: ThemeChoice) {
  try {
    if (next === "system") localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, next);
  } catch {
    /* storage can be unavailable in private mode */
  }
}

function systemTheme(): Theme {
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function resolve(next: ThemeChoice): Theme {
  return next === "system" ? systemTheme() : next;
}

function apply(theme: Theme) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", theme === "dark" ? DARK_BG : LIGHT_BG);
}

function commit(nextChoice: ThemeChoice, remember: boolean) {
  choice = nextChoice;
  current = resolve(nextChoice);
  loaded = true;
  apply(current);
  if (remember) persist(nextChoice);
  emit();
}

/** Set a theme choice and apply it at once. */
export function setThemeChoice(next: ThemeChoice) {
  commit(next, true);
}

/** Flip between light and dark, and remember the result. */
export function toggleTheme() {
  setThemeChoice(current === "dark" ? "light" : "dark");
}

/**
 * Apply the saved choice (or the system setting) and keep it in sync when the
 * system theme or another tab changes. Called once before the app renders.
 */
export function initTheme() {
  commit(readStored(), false);

  window
    .matchMedia?.("(prefers-color-scheme: dark)")
    .addEventListener("change", () => {
      if (choice !== "system") return;
      current = systemTheme();
      apply(current);
      emit();
    });

  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY) return;
    commit(readStored(), false);
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getTheme(): Theme {
  if (!loaded) {
    const stored = readStored();
    choice = stored;
    current = resolve(stored);
    loaded = true;
  }
  return current;
}

function getChoice(): ThemeChoice {
  if (!loaded) {
    const stored = readStored();
    choice = stored;
    current = resolve(stored);
    loaded = true;
  }
  return choice;
}

/** The resolved palette in use. */
export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, getTheme, () => "light" as Theme);
}

/** What the visitor picked: light, dark, or follow the system. */
export function useThemeChoice(): ThemeChoice {
  return useSyncExternalStore(subscribe, getChoice, () => "system" as ThemeChoice);
}
