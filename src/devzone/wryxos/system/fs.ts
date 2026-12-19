//! High-level filesystem API for WryxOS applications.
//!
//! This is the single authoritative filesystem interface. All applications
//! (File Manager, WryxCode, Wryxterm) must use this instead of owning
//! separate filesystem state.

import type {
  FsEntry,
  FileOperationResult,
  ReadFileResult,
  MetadataResult,
  ListDirectoryResult,
  ExistsResult,
  FileTreeResult,
  SearchResult,
  StorageUsageResult,
  CwdResult,
  SnapshotResult,
} from './types';
import {
  fsOp,
  fsSnapshot,
  fsRestore,
  fsEvents,
  fsEventsDrain,
  fsApiVersion,
} from './kernextWasm';
import { INITIAL_FS_ENTRIES } from '../data/initialFs';

// Virtual WryxFS workspace cwd (browser-only; independent of the real Ubuntu home).
const WRYXFS_DEFAULT_CWD =
  Object.keys(INITIAL_FS_ENTRIES).find((path) => /^\/home\/[^/]+\/projects\/[^/]+$/.test(path)) ?? '/';
const cwdCache = { value: WRYXFS_DEFAULT_CWD };

export async function getApiVersion(): Promise<number> {
  return fsApiVersion();
}

export async function snapshot(): Promise<SnapshotResult> {
  return fsSnapshot();
}

export async function restore(input: string): Promise<void> {
  const result = await fsRestore(input);
  if (!result.ok) throw new Error(result.error);
  cwdCache.value = JSON.parse(input).cwd || WRYXFS_DEFAULT_CWD;
}

export async function exists(path: string): Promise<boolean> {
  const result = await fsOp({ op: 'exists', path }) as ExistsResult;
  return result.ok && result.exists;
}

export async function listDirectory(path: string): Promise<FsEntry[]> {
  const result = await fsOp({ op: 'listDirectory', path }) as ListDirectoryResult;
  if (!result.ok) throw new Error((result as any).error);
  return result.entries;
}

export async function readFile(path: string): Promise<{ content: string; metadata: FsEntry }> {
  const result = await fsOp({ op: 'readFile', path });
  if (!result.ok) throw new Error(result.error);
  return { content: (result as ReadFileResult).content, metadata: (result as ReadFileResult).metadata };
}

export async function writeFile(path: string, content: string, linkedFileId?: string): Promise<void> {
  const result = await fsOp({ op: 'writeFile', path, content, linkedFileId }) as FileOperationResult;
  if (!result.ok) throw new Error(result.error);
}

export async function createFile(path: string, content: string, linkedFileId?: string): Promise<void> {
  const result = await fsOp({ op: 'createFile', path, content, linkedFileId }) as FileOperationResult;
  if (!result.ok) throw new Error(result.error);
}

export async function deleteFile(path: string, recursive = false): Promise<void> {
  const result = await fsOp({ op: 'delete', path, recursive }) as FileOperationResult;
  if (!result.ok) throw new Error(result.error);
}

export async function createDirectory(path: string): Promise<void> {
  const result = await fsOp({ op: 'createDirectory', path }) as FileOperationResult;
  if (!result.ok) throw new Error(result.error);
}

export async function move(source: string, destination: string): Promise<void> {
  const result = await fsOp({ op: 'move', source, destination }) as FileOperationResult;
  if (!result.ok) throw new Error(result.error);
}

export async function copy(source: string, destination: string): Promise<void> {
  const result = await fsOp({ op: 'copy', source, destination }) as FileOperationResult;
  if (!result.ok) throw new Error(result.error);
}

export async function rename(source: string, destination: string): Promise<void> {
  const result = await fsOp({ op: 'rename', source, destination }) as FileOperationResult;
  if (!result.ok) throw new Error(result.error);
}

export async function getMetadata(path: string): Promise<FsEntry> {
  const result = await fsOp({ op: 'getMetadata', path }) as MetadataResult;
  if (!result.ok) throw new Error((result as any).error);
  return result.metadata;
}

export async function getFileTree(path: string): Promise<string[]> {
  const result = await fsOp({ op: 'getFileTree', path }) as FileTreeResult;
  if (!result.ok) throw new Error((result as any).error);
  return result.paths;
}

export async function search(path: string, query: string): Promise<string[]> {
  const result = await fsOp({ op: 'search', path, query }) as SearchResult;
  if (!result.ok) throw new Error((result as any).error);
  return result.paths;
}

export async function getStorageUsage(): Promise<{ directories: number; files: number; bytes: number }> {
  const result = await fsOp({ op: 'getStorageUsage' }) as StorageUsageResult;
  if (!result.ok) throw new Error((result as any).error);
  return { directories: result.directories, files: result.files, bytes: result.bytes };
}

export async function importFile(path: string, content: string, linkedFileId?: string): Promise<void> {
  const result = await fsOp({ op: 'importFile', path, content, linkedFileId }) as FileOperationResult;
  if (!result.ok) throw new Error(result.error);
}

export async function exportFile(path: string): Promise<{ path: string; content: string }> {
  const result = await fsOp({ op: 'exportFile', path });
  if (!result.ok) throw new Error(result.error);
  return { path: (result as any).path, content: (result as any).content };
}

export async function setCwd(path: string): Promise<string> {
  const result = await fsOp({ op: 'setCwd', path }) as CwdResult;
  if (!result.ok) throw new Error((result as any).error);
  cwdCache.value = result.cwd;
  return result.cwd;
}

export function getCachedCwd(): string {
  return cwdCache.value;
}

export async function getEvents(): Promise<Array<{ seq: number; type: string; path: string }>> {
  const result = await fsEvents();
  if (!result.ok) throw new Error((result as any).error);
  return result.events;
}

export async function drainEvents(): Promise<void> {
  await fsEventsDrain();
}

// React hooks for subscriptions
import { useEffect, useState } from 'react';

export function useFsEvents(): Array<{ seq: number; type: string; path: string }> {
  const [events, setEvents] = useState<Array<{ seq: number; type: string; path: string }>>([]);
  const [lastSeq, setLastSeq] = useState(0);

  useEffect(() => {
    let mounted = true;
    let interval: ReturnType<typeof setInterval>;

    async function poll() {
      try {
        const events = await getEvents();
        if (!mounted) return;
        if (events.length > 0) {
          const maxSeq = Math.max(...events.map((e) => e.seq));
          if (maxSeq > lastSeq) {
            setLastSeq(maxSeq);
            setEvents((prev) => [...prev, ...events.filter((e) => e.seq > lastSeq)].slice(-256));
          }
        }
      } catch {
        // ignore transient errors
      }
      if (mounted) interval = setTimeout(poll, 500);
    }

    poll();
    return () => {
      mounted = false;
      if (interval) clearTimeout(interval);
    };
  }, [lastSeq]);

  return events;
}

export function useFsWatcher(path: string, enabled = true): FsEntry[] {
  const [entries, setEntries] = useState<FsEntry[]>([]);

  useEffect(() => {
    if (!enabled) return;
    let mounted = true;

    async function refresh() {
      try {
        const list = await listDirectory(path);
        if (mounted) setEntries(list);
      } catch {
        // ignore
      }
    }

    refresh();
    const interval = setInterval(refresh, 1000);
    return () => clearInterval(interval);
  }, [path, enabled]);

  return entries;
}
