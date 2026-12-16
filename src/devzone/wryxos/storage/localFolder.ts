//! Local folder storage adapter using File System Access API.
//!
//! Allows the user to select a Windows folder as the primary external storage.
//! Falls back gracefully when permissions are revoked or folder is unavailable.

export interface LocalFolderState {
  handle: FileSystemDirectoryHandle | null;
  permissionState: PermissionState | 'unknown' | null;
  lastPath: string | null;
  available: boolean;
}

let localFolderState: LocalFolderState = {
  handle: null,
  permissionState: null,
  lastPath: null,
  available: false,
};

const STORAGE_KEY = 'wryxos-local-folder';

export async function requestLocalFolder(): Promise<FileSystemDirectoryHandle | null> {
  if (!('showDirectoryPicker' in window)) {
    throw new Error('File System Access API not supported');
  }

  try {
    const handle = await (window as any).showDirectoryPicker({
      mode: 'readwrite',
      startIn: 'documents',
    });

    // Verify write permission (TypeScript types may not include requestPermission)
    const permission = await (handle as any).requestPermission({ mode: 'readwrite' });
    if (permission !== 'granted') {
      throw new Error('Write permission not granted for selected folder');
    }

    localFolderState = {
      handle,
      permissionState: permission,
      lastPath: (handle as any).name || 'Unknown',
      available: true,
    };

    // Persist handle reference (will need re-grant on reload)
    await persistHandleReference(handle);
    return handle;
  } catch (error) {
    localFolderState.available = false;
    throw error;
  }
}

async function persistHandleReference(handle: FileSystemDirectoryHandle): Promise<void> {
  try {
    // Store minimal info for UI display; actual handle cannot be serialized
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      name: (handle as any).name,
      timestamp: Date.now(),
    }));
  } catch {
    // Ignore storage errors
  }
}

export async function restoreLocalFolder(): Promise<boolean> {
  if (!('showDirectoryPicker' in window)) return false;

  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return false;

    const { name } = JSON.parse(stored);
    // Cannot auto-restore handle; user must re-grant permission
    // But we can show the previous folder name in UI
    localFolderState.lastPath = name;
    localFolderState.permissionState = 'prompt';
    return true;
  } catch {
    return false;
  }
}

export async function verifyLocalFolderPermission(): Promise<boolean> {
  if (!localFolderState.handle) return false;

  try {
    const permission = await (localFolderState.handle as any).requestPermission({ mode: 'readwrite' });
    localFolderState.permissionState = permission;
    localFolderState.available = permission === 'granted';
    return permission === 'granted';
  } catch {
    localFolderState.available = false;
    localFolderState.permissionState = 'denied';
    return false;
  }
}

export function getLocalFolderState(): LocalFolderState {
  return { ...localFolderState };
}

export function setLocalFolderHandle(handle: FileSystemDirectoryHandle | null): void {
  if (handle) {
    localFolderState = {
      handle,
      permissionState: 'granted',
      lastPath: (handle as any).name || 'Unknown',
      available: true,
    };
  } else {
    localFolderState = {
      handle: null,
      permissionState: 'unknown',
      lastPath: null,
      available: false,
    };
  }
}

export async function localReadFile(path: string): Promise<string | null> {
  if (!localFolderState.handle || !localFolderState.available) return null;

  try {
    const parts = path.split('/').filter(Boolean);
    const fileName = parts.pop();
    if (!fileName) return null;

    let current: FileSystemDirectoryHandle = localFolderState.handle;
    for (const part of parts) {
      current = await current.getDirectoryHandle(part);
    }

    const handle = await current.getFileHandle(fileName);
    const file = await handle.getFile();
    return await file.text();
  } catch {
    return null;
  }
}

export async function localWriteFile(path: string, content: string): Promise<boolean> {
  if (!localFolderState.handle || !localFolderState.available) return false;

  try {
    const parts = path.split('/').filter(Boolean);
    const fileName = parts.pop();
    if (!fileName) return false;

    let current: FileSystemDirectoryHandle = localFolderState.handle;
    for (const part of parts) {
      current = await current.getDirectoryHandle(part, { create: true });
    }

    const handle = await current.getFileHandle(fileName, { create: true });
    const writable = await handle.createWritable();
    await writable.write(content);
    await writable.close();
    return true;
  } catch (error) {
    console.error('Local folder write failed:', error);
    return false;
  }
}

export async function localDeleteFile(path: string): Promise<boolean> {
  if (!localFolderState.handle || !localFolderState.available) return false;

  try {
    const parts = path.split('/').filter(Boolean);
    const fileName = parts.pop();
    if (!fileName) return false;

    let current: FileSystemDirectoryHandle = localFolderState.handle;
    for (const part of parts) {
      current = await current.getDirectoryHandle(part);
    }

    await current.removeEntry(fileName);
    return true;
  } catch {
    return false;
  }
}

export async function localListDirectory(path: string): Promise<{ name: string; kind: 'file' | 'directory' }[]> {
  if (!localFolderState.handle || !localFolderState.available) return [];

  try {
    const parts = path.split('/').filter(Boolean);
    let current: FileSystemDirectoryHandle = localFolderState.handle;

    for (const part of parts) {
      current = await current.getDirectoryHandle(part);
    }

    const entries: { name: string; kind: 'file' | 'directory' }[] = [];
    // TypeScript doesn't know about the async iterator on FileSystemDirectoryHandle
    const dirHandle = current as any;
    for await (const [name, entry] of dirHandle.entries()) {
      entries.push({ name, kind: entry.kind });
    }
    return entries;
  } catch {
    return [];
  }
}

export async function localCreateDirectory(path: string): Promise<boolean> {
  if (!localFolderState.handle || !localFolderState.available) return false;

  try {
    const parts = path.split('/').filter(Boolean);
    let current: FileSystemDirectoryHandle = localFolderState.handle;

    for (const part of parts) {
      current = await current.getDirectoryHandle(part, { create: true });
    }
    return true;
  } catch {
    return false;
  }
}

export async function localGetQuota(): Promise<{ usage: number; quota: number } | null> {
  // File System Access API doesn't expose quota directly
  // Use storage estimate as proxy
  if ('storage' in navigator && 'estimate' in navigator.storage) {
    try {
      const estimate = await navigator.storage.estimate();
      return { usage: estimate.usage || 0, quota: estimate.quota || 0 };
    } catch {
      return null;
    }
  }
  return null;
}

export function isLocalFolderSupported(): boolean {
  return 'showDirectoryPicker' in window;
}
