//! OPFS (Origin Private File System) adapter for WryxOS.
//!
//! Provides persistent file storage in the browser when local folder access
//! is not available or not granted. Works in all modern browsers with
//! secure contexts (HTTPS/localhost).

export interface OPFSHandle {
  root: FileSystemDirectoryHandle;
  ready: boolean;
}

let opfsHandle: OPFSHandle | null = null;

export async function initOPFS(): Promise<FileSystemDirectoryHandle> {
  if (opfsHandle?.ready && opfsHandle.root) {
    return opfsHandle.root;
  }

  if (!('storage' in navigator) || !('getDirectory' in navigator.storage)) {
    throw new Error('OPFS not supported in this browser');
  }

  try {
    const root = await navigator.storage.getDirectory();
    opfsHandle = { root, ready: true };
    return root;
  } catch (error) {
    throw new Error(`Failed to initialize OPFS: ${error}`);
  }
}

export async function opfsGetFileHandle(
  path: string,
  options?: { create?: boolean }
): Promise<FileSystemFileHandle | null> {
  const root = await initOPFS();
  const parts = path.split('/').filter(Boolean);
  let current: FileSystemDirectoryHandle = root;

  for (let i = 0; i < parts.length - 1; i++) {
    try {
      current = await current.getDirectoryHandle(parts[i], { create: options?.create ?? false });
    } catch {
      return null;
    }
  }

  const fileName = parts[parts.length - 1];
  if (!fileName) return null;

  try {
    return await current.getFileHandle(fileName, { create: options?.create ?? false });
  } catch {
    return null;
  }
}

export async function opfsGetDirectoryHandle(
  path: string,
  options?: { create?: boolean }
): Promise<FileSystemDirectoryHandle | null> {
  const root = await initOPFS();
  const parts = path.split('/').filter(Boolean);
  let current: FileSystemDirectoryHandle = root;

  for (const part of parts) {
    try {
      current = await current.getDirectoryHandle(part, { create: options?.create ?? false });
    } catch {
      return null;
    }
  }

  return current;
}

export async function opfsReadFile(path: string): Promise<string | null> {
  const handle = await opfsGetFileHandle(path);
  if (!handle) return null;

  try {
    const file = await handle.getFile();
    return await file.text();
  } catch {
    return null;
  }
}

export async function opfsWriteFile(path: string, content: string): Promise<boolean> {
  const root = await initOPFS();
  const parts = path.split('/').filter(Boolean);
  const fileName = parts.pop();
  if (!fileName) return false;

  let current: FileSystemDirectoryHandle = root;
  for (const part of parts) {
    current = await current.getDirectoryHandle(part, { create: true });
  }

  try {
    const handle = await current.getFileHandle(fileName, { create: true });
    const writable = await handle.createWritable();
    await writable.write(content);
    await writable.close();
    return true;
  } catch {
    return false;
  }
}

export async function opfsDeleteFile(path: string): Promise<boolean> {
  const root = await initOPFS();
  const parts = path.split('/').filter(Boolean);
  const fileName = parts.pop();
  if (!fileName) return false;

  let current: FileSystemDirectoryHandle = root;
  for (const part of parts) {
    try {
      current = await current.getDirectoryHandle(part);
    } catch {
      return false;
    }
  }

  try {
    await current.removeEntry(fileName);
    return true;
  } catch {
    return false;
  }
}

export async function opfsListDirectory(path: string): Promise<{ name: string; kind: 'file' | 'directory' }[]> {
  const handle = await opfsGetDirectoryHandle(path);
  if (!handle) return [];

  const entries: { name: string; kind: 'file' | 'directory' }[] = [];
  const dirHandle = handle as any;
  for await (const [name, entry] of dirHandle.entries()) {
    entries.push({ name, kind: entry.kind });
  }
  return entries;
}

export async function opfsCreateDirectory(path: string): Promise<boolean> {
  try {
    await opfsGetDirectoryHandle(path, { create: true });
    return true;
  } catch {
    return false;
  }
}

export async function opfsGetFileSize(path: string): Promise<number | null> {
  const handle = await opfsGetFileHandle(path);
  if (!handle) return null;

  try {
    const file = await handle.getFile();
    return file.size;
  } catch {
    return null;
  }
}

export async function opfsGetQuota(): Promise<{ usage: number; quota: number } | null> {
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
