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

export const memoryStore = new Map<string, string>();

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

/** Reset the in-memory fallback store AND localStorage (used by tests). */
export function clearMemoryStoreForTests(): void {
  memoryStore.clear();
  try {
    if (typeof localStorage !== 'undefined') {
      if (typeof localStorage.clear === 'function') {
        localStorage.clear();
      } else {
        // Some polyfills don't have clear(); remove all keys manually.
        const keys: string[] = [];
        try {
          const len = localStorage.length;
          for (let i = 0; i < len; i++) {
            const key = localStorage.key(i);
            if (key) keys.push(key);
          }
        } catch {
          // If length/key don't work, we can't iterate.
        }
        for (const key of keys) {
          try {
            localStorage.removeItem(key);
          } catch {
            // Ignore
          }
        }
      }
      // Also explicitly remove our known keys in case the above didn't work
      try {
        localStorage.removeItem('wryxos-user-preferences-v1');
        localStorage.removeItem('wryxos-packages-installed-v1');
        localStorage.removeItem('wryxos-app-permission-overrides-v1');
        localStorage.removeItem('wryxos-notifications-v1');
        localStorage.removeItem('wryxos-linux-settings-v1');
        localStorage.removeItem('wryxos-recovery-state-v1');
        localStorage.removeItem('companion-pairing');
      } catch {
        // Ignore
      }
    }
  } catch {
    // Ignore errors clearing localStorage (e.g., in sandboxed frames).
  }
}
