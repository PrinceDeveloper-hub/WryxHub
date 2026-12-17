//! WryxFS mount table (read-only view).
//!
//! WryxOS exposes one authoritative filesystem (KERNEXT WASM KernelFs) at `/`.
//! Persistence is delegated to a storage backend (local folder, OPFS or
//! IndexedDB). The browser cannot mount arbitrary host or WSL paths, so those
//! entries are reported as unavailable instead of being faked.

export type MountKind = 'wryxfs' | 'host-folder' | 'wsl';
export type MountStatus = 'mounted' | 'unavailable';

export interface MountInfo {
  path: string;
  kind: MountKind;
  label: string;
  status: MountStatus;
  detail: string;
  readOnly: boolean;
}

export async function getMounts(): Promise<MountInfo[]> {
  const mounts: MountInfo[] = [];

  let backendLabel = 'memory (not persisted)';
  let localFolderAvailable = false;
  let localPermission: string | undefined;
  try {
    const storage = await import('../storage');
    const status = await storage.getStatus();
    backendLabel = status.backend;
    localFolderAvailable = status.backend === 'local-folder' && status.available;
    localPermission = status.permissionState;
  } catch {
    // Storage module unavailable (e.g. non-browser test): report memory mode.
  }

  mounts.push({
    path: '/',
    kind: 'wryxfs',
    label: 'WryxFS',
    status: 'mounted',
    detail: `KERNEXT WASM KernelFs · persistence backend: ${backendLabel}`,
    readOnly: false,
  });

  mounts.push({
    path: '/mnt/host-folder',
    kind: 'host-folder',
    label: 'Local Folder (Windows)',
    status: localFolderAvailable ? 'mounted' : 'unavailable',
    detail: localFolderAvailable
      ? `File System Access API folder${localPermission ? ` (permission: ${localPermission})` : ''}`
      : 'Select "Local Folder (Windows)" in Storage to grant a directory handle',
    readOnly: false,
  });

  mounts.push({
    path: '/mnt/wsl',
    kind: 'wsl',
    label: 'WSL Filesystem',
    status: 'unavailable',
    detail:
      'Browsers cannot mount WSL filesystems. Use Linux Integration (WSL shell via WryxBridge) for Linux commands and files.',
    readOnly: true,
  });

  return mounts;
}
