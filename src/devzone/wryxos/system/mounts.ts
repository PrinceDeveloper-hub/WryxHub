//! WryxFS / WSL mount table (read-only view).
//!
//! WryxFS is the browser-side virtual filesystem (KERNEXT WASM KernelFs) at `/`.
//! Its persistence is delegated to a storage backend (local folder, OPFS or
//! IndexedDB). The real Ubuntu filesystem is not mounted into the browser: it
//! is reached through the WryxBridge companion and reported here only while the
//! companion confirms a connected WSL distribution. Unavailable entries state
//! why instead of being faked.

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

  try {
    const { discoverLinuxEnvironment, getCachedLinuxEnvironment } = await import('./linuxSystem');
    const env = await discoverLinuxEnvironment();
    if (env.status === 'connected' && env.distro) {
      mounts.push({
        path: `/mnt/wsl/${env.distro}`,
        kind: 'wsl',
        label: `WSL: ${env.distro} (${env.osName ?? 'Linux'})`,
        status: 'mounted',
        detail: `Real WSL filesystem via WryxBridge (browse it in File Manager → Ubuntu (WSL)) · user ${env.user ?? 'unknown'} · home ${env.home ?? 'unknown'} · kernel ${env.kernel ?? 'unknown'}`,
        readOnly: false,
      });
    } else {
      const cached = getCachedLinuxEnvironment();
      mounts.push({
        path: '/mnt/wsl',
        kind: 'wsl',
        label: 'WSL Filesystem',
        status: 'unavailable',
        detail:
          cached?.error ??
          env.error ??
          'WSL is not connected. Start the WryxBridge companion and pair it to access the real Ubuntu filesystem.',
        readOnly: false,
      });
    }
  } catch {
    mounts.push({
      path: '/mnt/wsl',
      kind: 'wsl',
      label: 'WSL Filesystem',
      status: 'unavailable',
      detail: 'WryxBridge companion is unavailable; real WSL filesystem access requires it.',
      readOnly: false,
    });
  }

  return mounts;
}
