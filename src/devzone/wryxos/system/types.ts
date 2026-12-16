//! TypeScript types for the WryxOS System API.
//!
//! These mirror the Rust `sysapi.rs` request/response shapes without depending
//! on the WASM module directly. The adapter layer handles the C ABI bridge.

export interface FileResult {
  ok: true;
  path: string;
}

export interface FileError {
  ok: false;
  error: string;
}

export type FileOperationResult = FileResult | FileError;

export interface FsEntry {
  name: string;
  type: 'dir' | 'file';
  path: string;
  size: string;
  modified: string;
  permissions: string;
  linkedFileId?: string;
}

export interface ReadFileResult {
  ok: true;
  content: string;
  metadata: FsEntry;
}

export interface MetadataResult {
  ok: true;
  metadata: FsEntry;
}

export interface ListDirectoryResult {
  ok: true;
  entries: FsEntry[];
}

export interface ExistsResult {
  ok: true;
  exists: boolean;
}

export interface FileTreeResult {
  ok: true;
  paths: string[];
}

export interface SearchResult {
  ok: true;
  paths: string[];
}

export interface StorageUsageResult {
  ok: true;
  directories: number;
  files: number;
  bytes: number;
}

export interface CwdResult {
  ok: true;
  cwd: string;
}

export interface SnapshotResult {
  ok: true;
  version: number;
  cwd: string;
  entries: { path: string; items: FsEntry[] }[];
  files: { path: string; content: string }[];
  links: { path: string; id: string }[];
  history: string[];
}

export interface FsEvent {
  seq: number;
  type: string;
  path: string;
}

export interface EventsResult {
  ok: true;
  events: FsEvent[];
}

// Request types for wryx_fs_op
export type FsOpRequest =
  | { op: 'exists'; path: string }
  | { op: 'listDirectory'; path: string }
  | { op: 'readFile'; path: string }
  | { op: 'getMetadata'; path: string }
  | { op: 'getFileTree'; path: string }
  | { op: 'search'; path: string; query: string }
  | { op: 'getStorageUsage' }
  | { op: 'setCwd'; path: string }
  | { op: 'createDirectory'; path: string }
  | { op: 'createFile'; path: string; content?: string; linkedFileId?: string }
  | { op: 'writeFile'; path: string; content: string; linkedFileId?: string }
  | { op: 'delete'; path: string; recursive?: boolean }
  | { op: 'move' | 'rename' | 'copy'; source: string; destination: string }
  | { op: 'importFile'; path: string; content: string; linkedFileId?: string }
  | { op: 'exportFile'; path: string };

export type FsOpResponse =
  | ExistsResult
  | ListDirectoryResult
  | ReadFileResult
  | MetadataResult
  | FileTreeResult
  | SearchResult
  | StorageUsageResult
  | CwdResult
  | FileOperationResult
  | { ok: false; error: string };
