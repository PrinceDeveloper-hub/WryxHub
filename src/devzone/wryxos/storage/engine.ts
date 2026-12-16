//! Unified storage engine for WryxOS.
//!
//! Coordinates between local folder (primary), OPFS (fallback), and IndexedDB
//! (metadata/config). Provides a single API for the system filesystem.

import type { StorageBackend, StorageConfig, StorageStatus, StoredSnapshot } from './types';
import { STORAGE_DB_NAME, STORAGE_VERSION, CURRENT_FS_VERSION, MIGRATIONS } from './types';
import {
  openDB,
  putConfig,
  getConfig,
  putSnapshot,
  getLatestSnapshot,
  putRecoveryState,
  getRecoveryState,
  getStorageEstimate as idbGetEstimate,
  clearAllData,
} from './indexeddb';
import {
  initOPFS,
  opfsReadFile,
  opfsWriteFile,
  opfsDeleteFile,
  opfsListDirectory,
  opfsCreateDirectory,
  opfsGetQuota,
} from './opfs';
import {
  requestLocalFolder,
  restoreLocalFolder,
  verifyLocalFolderPermission,
  getLocalFolderState,
  setLocalFolderHandle,
  localReadFile,
  localWriteFile,
  localDeleteFile,
  localListDirectory,
  localCreateDirectory,
  localGetQuota,
  isLocalFolderSupported,
} from './localFolder';
import { fs } from '../system';

type BackendType = 'local-folder' | 'opfs' | 'indexeddb';

interface EngineState {
  backend: BackendType;
  initialized: boolean;
  config: StorageConfig | null;
  lastSync: number;
}

let engineState: EngineState = {
  backend: 'indexeddb',
  initialized: false,
  config: null,
  lastSync: 0,
};

const SYNC_INTERVAL_MS = 30000; // 30 seconds
let syncTimer: ReturnType<typeof setInterval> | null = null;

export async function initStorage(): Promise<StorageBackend> {
  if (engineState.initialized) return engineState.backend;

  // Load stored config
  const storedConfig = await getConfig<StorageConfig>('storage-config');
  if (storedConfig) {
    engineState.config = storedConfig;
    engineState.backend = storedConfig.backend;
  }

  // Try to restore local folder if it was the backend
  if (engineState.backend === 'local-folder' && isLocalFolderSupported()) {
    const restored = await restoreLocalFolder();
    if (restored) {
      const verified = await verifyLocalFolderPermission();
      if (!verified) {
        // Fall back to OPFS
        engineState.backend = 'opfs';
        await saveConfig();
      }
    } else {
      engineState.backend = 'opfs';
      await saveConfig();
    }
  }

  // Initialize the active backend
  await initializeBackend(engineState.backend);
  engineState.initialized = true;

  // Start periodic sync
  startPeriodicSync();

  return engineState.backend;
}

async function initializeBackend(backend: BackendType): Promise<void> {
  switch (backend) {
    case 'local-folder': {
      const state = getLocalFolderState();
      if (!state.handle || !state.available) {
        throw new Error('Local folder not available');
      }
      break;
    }
    case 'opfs': {
      await initOPFS();
      break;
    }
    case 'indexeddb': {
      await openDB(STORAGE_DB_NAME, STORAGE_VERSION);
      break;
    }
  }
}

async function saveConfig(): Promise<void> {
  if (engineState.config) {
    engineState.config.backend = engineState.backend;
    engineState.config.lastMigrationVersion = CURRENT_FS_VERSION;
    await putConfig('storage-config', engineState.config);
  }
}

export async function setBackend(backend: BackendType): Promise<void> {
  if (backend === 'local-folder' && !isLocalFolderSupported()) {
    throw new Error('Local folder not supported in this browser');
  }

  if (backend === 'local-folder') {
    const handle = await requestLocalFolder();
    setLocalFolderHandle(handle);
  }

  await initializeBackend(backend);
  engineState.backend = backend;
  await saveConfig();
}

export function getBackend(): StorageBackend {
  return engineState.backend;
}

export function getEngineState(): EngineState {
  return { ...engineState };
}

export async function getStatus(): Promise<StorageStatus> {
  const state = getLocalFolderState();

  const permissionState = state.permissionState === 'granted' || state.permissionState === 'denied' || state.permissionState === 'prompt'
    ? state.permissionState
    : undefined;

  switch (engineState.backend) {
    case 'local-folder': {
      const quota = await localGetQuota();
      return {
        backend: 'local-folder',
        available: state.available,
        permissionState,
        lastSync: engineState.lastSync,
        quota: quota?.quota,
        usage: quota?.usage,
      };
    }
    case 'opfs': {
      const quota = await opfsGetQuota();
      const estimate = await idbGetEstimate();
      return {
        backend: 'opfs',
        available: true,
        lastSync: engineState.lastSync,
        quota: quota?.quota || estimate?.quota,
        usage: quota?.usage || estimate?.usage,
      };
    }
    case 'indexeddb': {
      const estimate = await idbGetEstimate();
      return {
        backend: 'indexeddb',
        available: true,
        lastSync: engineState.lastSync,
        quota: estimate?.quota,
        usage: estimate?.usage,
      };
    }
  }
}

export async function persistSnapshot(): Promise<void> {
  try {
    const snapshot = await fs.snapshot();
    const stored: StoredSnapshot = {
      timestamp: Date.now(),
      ...snapshot,
      version: CURRENT_FS_VERSION,
    };

    await putSnapshot(stored);
    engineState.lastSync = Date.now();
    await putConfig('last-sync', engineState.lastSync);
  } catch (error) {
    console.error('Failed to persist snapshot:', error);
    throw error;
  }
}

export async function loadSnapshot(): Promise<StoredSnapshot | null> {
  const snapshot = await getLatestSnapshot();
  if (!snapshot) return null;

  // Run migrations if needed
  if (snapshot.version < CURRENT_FS_VERSION) {
    return migrateSnapshot(snapshot);
  }

  return snapshot;
}

async function migrateSnapshot(snapshot: StoredSnapshot): Promise<StoredSnapshot> {
  let current = snapshot;
  for (const migration of MIGRATIONS) {
    if (current.version >= migration.fromVersion && current.version < migration.toVersion) {
      current = {
        ...current,
        version: migration.toVersion,
        ...migration.migrate(current),
      };
    }
  }
  return current;
}

export async function restoreFromSnapshot(snapshot: StoredSnapshot): Promise<void> {
  const snapshotJson = JSON.stringify({
    version: snapshot.version,
    cwd: snapshot.cwd,
    entries: snapshot.entries,
    files: snapshot.files,
    links: snapshot.links,
    history: snapshot.history,
  });

  await fs.restore(snapshotJson);
  engineState.lastSync = Date.now();
}

export async function saveRecoveryState(state: any): Promise<void> {
  await putRecoveryState(state);
}

export async function loadRecoveryState(): Promise<any> {
  return getRecoveryState();
}

export async function clearStorage(): Promise<void> {
  await clearAllData();
  localStorage.removeItem('wryxos-local-folder');
  engineState = {
    backend: 'indexeddb',
    initialized: false,
    config: null,
    lastSync: 0,
  };
}

function startPeriodicSync(): void {
  if (syncTimer) clearInterval(syncTimer);
  syncTimer = setInterval(async () => {
    if (engineState.initialized && engineState.backend !== 'indexeddb') {
      try {
        await persistSnapshot();
      } catch {
        // Ignore sync errors
      }
    }
  }, SYNC_INTERVAL_MS);
}

export function stopPeriodicSync(): void {
  if (syncTimer) {
    clearInterval(syncTimer);
    syncTimer = null;
  }
}

// File operations that delegate to the active backend
export async function readFile(path: string): Promise<string | null> {
  switch (engineState.backend) {
    case 'local-folder':
      return localReadFile(path);
    case 'opfs':
      return opfsReadFile(path);
    case 'indexeddb':
      // Files not stored directly in IndexedDB; use WASM as source
      try {
        const result = await fs.readFile(path);
        return result.content;
      } catch {
        return null;
      }
  }
}

export async function writeFile(path: string, content: string): Promise<boolean> {
  // Always write to WASM first (authoritative)
  try {
    await fs.writeFile(path, content);
  } catch {
    return false;
  }

  // Then persist to active backend
  switch (engineState.backend) {
    case 'local-folder':
      return localWriteFile(path, content);
    case 'opfs':
      return opfsWriteFile(path, content);
    case 'indexeddb':
      // Persistence happens via periodic snapshot
      return true;
  }
}

export async function deleteFile(path: string): Promise<boolean> {
  try {
    await fs.deleteFile(path);
  } catch {
    return false;
  }

  switch (engineState.backend) {
    case 'local-folder':
      return localDeleteFile(path);
    case 'opfs':
      return opfsDeleteFile(path);
    case 'indexeddb':
      return true;
  }
}

export async function listDirectory(path: string): Promise<{ name: string; kind: 'file' | 'directory' }[]> {
  switch (engineState.backend) {
    case 'local-folder':
      return localListDirectory(path);
    case 'opfs':
      return opfsListDirectory(path);
    case 'indexeddb':
      try {
        const entries = await fs.listDirectory(path);
        return entries.map((e) => ({ name: e.name, kind: e.type === 'dir' ? 'directory' : 'file' }));
      } catch {
        return [];
      }
  }
}

export async function createDirectory(path: string): Promise<boolean> {
  try {
    await fs.createDirectory(path);
  } catch {
    return false;
  }

  switch (engineState.backend) {
    case 'local-folder':
      return localCreateDirectory(path);
    case 'opfs':
      return opfsCreateDirectory(path);
    case 'indexeddb':
      return true;
  }
}

export async function getQuota(): Promise<{ usage: number; quota: number } | null> {
  switch (engineState.backend) {
    case 'local-folder':
      return localGetQuota();
    case 'opfs':
      return opfsGetQuota();
    case 'indexeddb':
      return idbGetEstimate();
  }
}
