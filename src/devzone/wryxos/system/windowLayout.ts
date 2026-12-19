//! Persisted WryxOS window geometry.
//!
//! Window positions and sizes are small metadata records, so they live beside
//! the other WryxOS metadata in the browser-safe store rather than in WryxFS.
//! The user's window preferences decide which parts are restored and whether
//! dragged/resized values snap to a grid.

import type { AppId, WindowState } from '../types/wryxos';
import { readStoredJson, removeStoredJson, writeStoredJson } from './store';
import type { UserPreferences } from './userPreferences';

export const WINDOW_LAYOUT_KEY = 'wryxos-window-layout-v1';

export type WindowGeometry = Pick<WindowState, 'x' | 'y' | 'width' | 'height'>;

export interface StoredWindowLayout {
  version: 1;
  windows: Partial<Record<AppId, WindowGeometry>>;
}

const APP_IDS: AppId[] = [
  'terminal',
  'editor',
  'monitor',
  'files',
  'browser',
  'settings',
  'wryxpkg',
];

function safeNumber(value: unknown, fallback: number, min = 0): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(min, value)
    : fallback;
}

/** Read a previously stored layout, ignoring malformed or unknown entries. */
export function loadWindowLayout(): StoredWindowLayout | null {
  const stored = readStoredJson<Partial<StoredWindowLayout> | null>(WINDOW_LAYOUT_KEY, null);
  if (!stored || stored.version !== 1 || typeof stored.windows !== 'object' || !stored.windows) {
    return null;
  }

  const windows: StoredWindowLayout['windows'] = {};
  for (const id of APP_IDS) {
    const candidate = stored.windows[id];
    if (!candidate || typeof candidate !== 'object') continue;
    windows[id] = {
      x: safeNumber(candidate.x, 0),
      y: safeNumber(candidate.y, 0),
      width: safeNumber(candidate.width, 480, 320),
      height: safeNumber(candidate.height, 320, 220),
    };
  }

  return { version: 1, windows };
}

/** Persist window geometry while at least one restore option is enabled. */
export function saveWindowLayout(
  windows: Record<AppId, WindowState>,
  preferences: UserPreferences,
): void {
  const { rememberPositions, rememberSizes } = preferences.windows;
  if (!rememberPositions && !rememberSizes) {
    removeStoredJson(WINDOW_LAYOUT_KEY);
    return;
  }

  const stored: StoredWindowLayout = { version: 1, windows: {} };
  for (const id of APP_IDS) {
    const window = windows[id];
    if (!window) continue;
    stored.windows[id] = {
      x: window.x,
      y: window.y,
      width: window.width,
      height: window.height,
    };
  }

  writeStoredJson(WINDOW_LAYOUT_KEY, stored);
}

/**
 * Apply remembered geometry to freshly created windows. Values the user did
 * not ask to remember keep their boot-time defaults.
 */
export function applyWindowLayout(
  defaults: Record<AppId, WindowState>,
  stored: StoredWindowLayout | null,
  preferences: UserPreferences,
): Record<AppId, WindowState> {
  const { rememberPositions, rememberSizes } = preferences.windows;
  const result = { ...defaults };

  for (const id of APP_IDS) {
    const base = result[id];
    if (!base) continue;
    const saved = stored?.windows[id];
    result[id] = {
      ...base,
      x: rememberPositions && saved ? saved.x : base.x,
      y: rememberPositions && saved ? saved.y : base.y,
      width: rememberSizes && saved ? saved.width : base.width,
      height: rememberSizes && saved ? saved.height : base.height,
    };
  }

  return result;
}

/** Apply the configured default size to windows without a bespoke boot size. */
export function applyDefaultWindowSizes(
  defaults: Record<AppId, WindowState>,
  preferences: UserPreferences,
): Record<AppId, WindowState> {
  const width = safeNumber(preferences.windows.defaultWidth, 900, 480);
  const height = safeNumber(preferences.windows.defaultHeight, 600, 320);
  const result = { ...defaults };

  for (const id of ['files', 'browser', 'monitor', 'settings', 'wryxpkg'] as AppId[]) {
    const window = result[id];
    if (window) result[id] = { ...window, width, height };
  }

  return result;
}

/** Snap a dragged or resized value to the configured grid. */
export function snapWindowValue(
  value: number,
  preferences: UserPreferences,
  minimum = 0,
): number {
  const grid = preferences.windows.snapToGrid ? preferences.windows.gridSize : 0;
  const safe = Math.max(minimum, Number.isFinite(value) ? value : minimum);
  if (grid <= 0) return Math.round(safe);
  return Math.round(safe / grid) * grid;
}
