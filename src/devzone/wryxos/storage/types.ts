//! Storage engine types for WryxOS persistent filesystem.
//!
//! Defines the storage backend interface, configuration, and migration types.

export type StorageBackend = 'local-folder' | 'opfs' | 'indexeddb';

export interface StorageConfig {
  backend: StorageBackend;
  localFolderHandle?: FileSystemDirectoryHandle; // serialized as null, re-requested on load
  opfsRoot?: FileSystemDirectoryHandle;
  indexedDbName: string;
  version: number;
  lastMigrationVersion: number;
}

export interface StorageStatus {
  backend: StorageBackend;
  available: boolean;
  quota?: number;
  usage?: number;
  permissionState?: PermissionState;
  lastSync?: number;
  error?: string;
}

export interface StoredSnapshot {
  version: number;
  timestamp: number;
  cwd: string;
  entries: { path: string; items: any[] }[];
  files: { path: string; content: string }[];
  links: { path: string; id: string }[];
  history: string[];
}

export interface MigrationStep {
  fromVersion: number;
  toVersion: number;
  migrate: (data: any) => any;
}

export const STORAGE_DB_NAME = 'wryxos-storage';
export const STORAGE_VERSION = 1;
export const CURRENT_FS_VERSION = 1;

export const MIGRATIONS: MigrationStep[] = [
  // Future migrations go here
];
