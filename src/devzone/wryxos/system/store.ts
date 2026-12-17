//! Small, browser-safe JSON key/value persistence for WryxOS metadata.
//!
//! Filesystem data lives in WryxFS (persisted through the storage backends).
//! This module is only for small metadata records such as security config,
//! audit logs, recovery points and package installation records. When
//! `localStorage` is unavailable (Node tests, private mode), it falls back to an
//! in-memory map so callers still work without throwing.

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const memoryStore = new Map<string, string>();

function browserStorage(): StorageLike | null {
  try {
    if (typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function') {
      return localStorage;
    }
  } catch {
    // Access to localStorage can throw in sandboxed frames.
  }
  return null;
}

export function readStoredJson<T>(key: string, fallback: T): T {
  try {
    const storage = browserStorage();
    const raw = storage ? storage.getItem(key) : memoryStore.get(key) ?? null;
    if (raw == null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeStoredJson(key: string, value: unknown): boolean {
  try {
    const serialized = JSON.stringify(value);
    const storage = browserStorage();
    if (storage) {
      storage.setItem(key, serialized);
    } else {
      memoryStore.set(key, serialized);
    }
    return true;
  } catch {
    return false;
  }
}

export function removeStoredJson(key: string): void {
  try {
    const storage = browserStorage();
    if (storage) {
      storage.removeItem(key);
    } else {
      memoryStore.delete(key);
    }
  } catch {
    // Ignore storage failures.
  }
}

/** Reset the in-memory fallback store (used by tests). */
export function clearMemoryStoreForTests(): void {
  memoryStore.clear();
}
