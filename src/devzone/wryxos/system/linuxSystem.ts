//! WryxOS Linux (WSL) system service.
//!
//! Shared client for the real Ubuntu environment exposed by the WryxBridge
//! companion. All Linux-facing WryxOS apps (File Manager, System Monitor,
//! terminal) resolve the same distribution, home directory and identity from
//! this module. Every operation returns an honest result: nothing here reports
//! success unless the companion confirmed it ran inside the real distribution.

import {
  getStatus as getCompanionStatus,
  listWslDistros,
  onStatusChange,
  probeWslDistro,
  sendLinuxFsRequest,
  sendLinuxSystemRequest,
  type LinuxFsAction,
  type LinuxFsBridgeEntry,
} from './companion';
import {
  downloadLinuxFileStream,
  uploadLinuxFileStream,
  type DownloadFileOptions,
  type UploadFileOptions,
} from './fileTransfer';

export type LinuxEnvironmentStatus =
  | 'connected'
  | 'disconnected'
  | 'unpaired'
  | 'permission_denied'
  | 'failed';

export interface LinuxEnvironment {
  status: LinuxEnvironmentStatus;
  distro?: string;
  home?: string;
  user?: string;
  osName?: string;
  kernel?: string;
  arch?: string;
  shell?: string;
  error?: string;
  checkedAt: number;
}

export interface LinuxFsEntry {
  name: string;
  path: string;
  kind: 'file' | 'directory' | 'symlink' | 'other';
  size: number;
  mtime: number;
}

export interface LinuxFsResult {
  ok: boolean;
  error?: string;
  code?: string;
  entries?: LinuxFsEntry[];
  stat?: LinuxFsEntry & { mode?: string; owner?: string; group?: string };
  content?: string;
  exists?: boolean;
  size?: number;
  cancelled?: boolean;
}

export interface LinuxSystemInfo {
  distro: string;
  osName: string;
  kernel: string;
  arch: string;
  hostname: string;
  user: string;
  home: string;
  cpuCount: number;
  uptimeSeconds: number;
  loadAverage: [number, number, number];
  cpuTimes: [number, number, number, number, number, number, number, number];
  memoryTotalBytes: number;
  memoryAvailableBytes: number;
  memoryFreeBytes: number;
  swapTotalBytes: number;
  swapFreeBytes: number;
  diskTotalBytes: number;
  diskUsedBytes: number;
  diskAvailableBytes: number;
  diskMountPoint: string;
}

export interface LinuxProcessInfo {
  pid: number;
  ppid: number;
  user: string;
  state: string;
  cpuPercent: number;
  memoryPercent: number;
  rssBytes: number;
  elapsedSeconds: number;
  name: string;
  command: string;
}

export interface LinuxSystemResult {
  ok: boolean;
  error?: string;
  code?: string;
  system?: LinuxSystemInfo;
  processes?: LinuxProcessInfo[];
  killedPid?: number;
}

let envCache: { env: LinuxEnvironment; at: number } | null = null;
const CACHE_MS = 30000;

function toFsEntry(entry: LinuxFsBridgeEntry): LinuxFsEntry {
  return {
    name: String(entry.name ?? ''),
    path: String(entry.path ?? ''),
    kind:
      entry.kind === 'directory' || entry.kind === 'file' || entry.kind === 'symlink'
        ? entry.kind
        : 'other',
    size: Number(entry.size) || 0,
    mtime: Number(entry.mtime) || 0,
  };
}

function num(value: unknown, fallback = 0): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseSystemInfo(distro: string, raw: Record<string, unknown>): LinuxSystemInfo {
  const load = Array.isArray(raw.loadAverage) ? raw.loadAverage.map((v) => num(v)) : [];
  const cpu = Array.isArray(raw.cpuTimes) ? raw.cpuTimes.map((v) => num(v)) : [];
  return {
    distro: typeof raw.distro === 'string' ? raw.distro : distro,
    osName: String(raw.osName ?? 'unknown'),
    kernel: String(raw.kernel ?? 'unknown'),
    arch: String(raw.arch ?? 'unknown'),
    hostname: String(raw.hostname ?? 'unknown'),
    user: String(raw.user ?? 'unknown'),
    home: String(raw.home ?? ''),
    cpuCount: num(raw.cpuCount),
    uptimeSeconds: num(raw.uptimeSeconds),
    loadAverage: [load[0] ?? 0, load[1] ?? 0, load[2] ?? 0],
    cpuTimes: [
      cpu[0] ?? 0,
      cpu[1] ?? 0,
      cpu[2] ?? 0,
      cpu[3] ?? 0,
      cpu[4] ?? 0,
      cpu[5] ?? 0,
      cpu[6] ?? 0,
      cpu[7] ?? 0,
    ],
    memoryTotalBytes: num(raw.memoryTotalBytes),
    memoryAvailableBytes: num(raw.memoryAvailableBytes),
    memoryFreeBytes: num(raw.memoryFreeBytes),
    swapTotalBytes: num(raw.swapTotalBytes),
    swapFreeBytes: num(raw.swapFreeBytes),
    diskTotalBytes: num(raw.diskTotalBytes),
    diskUsedBytes: num(raw.diskUsedBytes),
    diskAvailableBytes: num(raw.diskAvailableBytes),
    diskMountPoint: String(raw.diskMountPoint ?? '/'),
  };
}

function parseProcess(raw: Record<string, unknown>): LinuxProcessInfo {
  return {
    pid: num(raw.pid),
    ppid: num(raw.ppid),
    user: String(raw.user ?? ''),
    state: String(raw.state ?? ''),
    cpuPercent: num(raw.cpuPercent),
    memoryPercent: num(raw.memoryPercent),
    rssBytes: num(raw.rssBytes),
    elapsedSeconds: num(raw.elapsedSeconds),
    name: String(raw.name ?? ''),
    command: String(raw.command ?? ''),
  };
}

function classifyCompanionError(error: string | undefined): LinuxEnvironmentStatus {
  if (!error) return 'failed';
  if (/not paired|not paired with companion/i.test(error)) return 'unpaired';
  if (/not connected/i.test(error)) return 'disconnected';
  if (/permission denied|operation not permitted|eacces/i.test(error)) return 'permission_denied';
  return 'failed';
}

/**
 * Resolve the real WSL distribution, identity and home directory through the
 * companion. Cached briefly so every WryxOS app shares one environment view.
 */
export async function discoverLinuxEnvironment(force = false): Promise<LinuxEnvironment> {
  if (!force && envCache && Date.now() - envCache.at < CACHE_MS) {
    return { ...envCache.env };
  }

  const status = getCompanionStatus();
  const make = (env: Omit<LinuxEnvironment, 'checkedAt'>): LinuxEnvironment => ({
    ...env,
    checkedAt: Date.now(),
  });

  if (!status.connected) {
    const env = make({
      status: 'disconnected',
      error: status.lastError ?? 'WryxBridge companion is not connected',
    });
    envCache = { env, at: Date.now() };
    return { ...env };
  }
  if (!status.paired) {
    const env = make({
      status: 'unpaired',
      error: 'Pair with the WryxBridge companion (Settings → System Integration)',
    });
    envCache = { env, at: Date.now() };
    return { ...env };
  }

  const list = await listWslDistros();
  if (!list.available) {
    const env = make({
      status: classifyCompanionError(list.error),
      error: list.error ?? 'Unable to list WSL distributions',
    });
    envCache = { env, at: Date.now() };
    return { ...env };
  }
  const selected = list.distros.find((distro) => distro.isDefault) ?? list.distros[0];
  if (!selected) {
    const env = make({
      status: 'failed',
      error: 'No WSL distributions are installed on this Windows host',
    });
    envCache = { env, at: Date.now() };
    return { ...env };
  }

  const probe = await probeWslDistro(selected.name);
  if (!probe.reachable) {
    const env = make({
      status: classifyCompanionError(probe.error),
      distro: selected.name,
      error: probe.error ?? `WSL distribution '${selected.name}' is not reachable`,
    });
    envCache = { env, at: Date.now() };
    return { ...env };
  }

  const sys = await getLinuxSystemInfo(selected.name);
  if (!sys.ok || !sys.system) {
    const env = make({
      status: classifyCompanionError(sys.error),
      distro: selected.name,
      home: probe.home,
      kernel: probe.kernel,
      shell: probe.shell,
      error: sys.error ?? 'Unable to read system information from the WSL distribution',
    });
    envCache = { env, at: Date.now() };
    return { ...env };
  }

  const env = make({
    status: 'connected',
    distro: selected.name,
    home: probe.home || sys.system.home,
    user: sys.system.user || undefined,
    osName: sys.system.osName,
    kernel: probe.kernel || sys.system.kernel,
    arch: sys.system.arch,
    shell: probe.shell,
  });
  envCache = { env, at: Date.now() };
  return { ...env };
}

/** Last resolved environment without performing I/O. */
export function getCachedLinuxEnvironment(): LinuxEnvironment | null {
  return envCache ? { ...envCache.env } : null;
}

export function resetLinuxEnvironmentCache(): void {
  envCache = null;
}

// Never serve stale Ubuntu identity/directory state after the companion
// disconnects or the pairing session is revoked/expired.
onStatusChange((status) => {
  if (!status.connected || !status.paired) resetLinuxEnvironmentCache();
});

/* -------------------------------------------------------------------------- */
/* Filesystem                                                                 */
/* -------------------------------------------------------------------------- */

async function fsRequest(
  distro: string,
  action: LinuxFsAction,
  path: string,
  extra: { destination?: string; content?: string } = {},
  timeoutMs?: number,
): Promise<LinuxFsResult> {
  const response = await sendLinuxFsRequest(
    { distro, action, path, destination: extra.destination, content: extra.content },
    timeoutMs,
  );
  return {
    ok: response.ok,
    error: response.error,
    code: response.code,
    entries: response.entries?.map(toFsEntry),
    stat: response.stat
      ? {
          ...toFsEntry(response.stat),
          mode: response.stat.mode,
          owner: response.stat.owner,
          group: response.stat.group,
        }
      : undefined,
    content: response.content,
    exists: response.exists,
  };
}

export function listLinuxDirectory(distro: string, path: string): Promise<LinuxFsResult> {
  return fsRequest(distro, 'list', path);
}

export function statLinuxPath(distro: string, path: string): Promise<LinuxFsResult> {
  return fsRequest(distro, 'stat', path);
}

/** Download a real Ubuntu file as bytes through the chunked, SHA-256 verified stream. */
export async function downloadLinuxFile(
  distro: string,
  path: string,
  options: DownloadFileOptions = {},
): Promise<LinuxFsResult & { data?: Uint8Array; size?: number; sha256?: string; cancelled?: boolean }> {
  const result = await downloadLinuxFileStream(distro, path, options);
  if (!result.ok) {
    return { ok: false, error: result.error, code: result.code, cancelled: result.cancelled };
  }
  return {
    ok: true,
    data: result.data,
    size: result.size,
    sha256: result.sha256,
  };
}

/** Upload bytes/Blob to a real Ubuntu file through the resumable staged stream. */
export async function uploadLinuxFile(
  distro: string,
  path: string,
  source: Blob | Uint8Array,
  options: UploadFileOptions = {},
): Promise<LinuxFsResult & { size?: number; sha256?: string; transferId?: string; cancelled?: boolean }> {
  const result = await uploadLinuxFileStream(distro, path, source, options);
  if (!result.ok) {
    return {
      ok: false,
      error: result.error,
      code: result.code,
      cancelled: result.cancelled,
      transferId: result.transferId,
    };
  }
  return {
    ok: true,
    size: result.size,
    sha256: result.sha256,
    transferId: result.transferId,
  };
}

export async function readLinuxFile(
  distro: string,
  path: string,
  options: Omit<DownloadFileOptions, 'onChunk'> = {},
): Promise<LinuxFsResult> {
  const result = await downloadLinuxFileStream(distro, path, options);
  if (!result.ok || !result.data) {
    return { ok: false, error: result.error ?? 'Unable to read file', code: result.code };
  }
  try {
    const content = new TextDecoder('utf-8', { fatal: false }).decode(result.data);
    return { ok: true, content };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
      code: 'failed',
    };
  }
}

export async function writeLinuxFile(
  distro: string,
  path: string,
  content: string,
  options: UploadFileOptions = {},
): Promise<LinuxFsResult> {
  const bytes = new TextEncoder().encode(content);
  const result = await uploadLinuxFileStream(distro, path, bytes, {
    ...options,
    timeoutMs: options.timeoutMs ?? 30000,
  });
  if (!result.ok) {
    return {
      ok: false,
      error: result.error ?? 'Unable to write file',
      code: result.code,
      cancelled: result.cancelled,
    };
  }
  return { ok: true, size: result.size };
}

export function createLinuxDirectory(distro: string, path: string): Promise<LinuxFsResult> {
  return fsRequest(distro, 'mkdir', path);
}

export function deleteLinuxPath(distro: string, path: string): Promise<LinuxFsResult> {
  return fsRequest(distro, 'delete', path);
}

export function renameLinuxPath(distro: string, source: string, destination: string): Promise<LinuxFsResult> {
  return fsRequest(distro, 'rename', source, { destination });
}

export function moveLinuxPath(distro: string, source: string, destination: string): Promise<LinuxFsResult> {
  return fsRequest(distro, 'rename', source, { destination });
}

export function copyLinuxPath(distro: string, source: string, destination: string): Promise<LinuxFsResult> {
  return fsRequest(distro, 'copy', source, { destination });
}

export function existsLinuxPath(distro: string, path: string): Promise<LinuxFsResult> {
  return fsRequest(distro, 'exists', path);
}

/* -------------------------------------------------------------------------- */
/* Host system information                                                    */
/* -------------------------------------------------------------------------- */

export async function getLinuxSystemInfo(distro: string): Promise<LinuxSystemResult> {
  const response = await sendLinuxSystemRequest({ distro, action: 'system_info' });
  return {
    ok: response.ok,
    error: response.error,
    code: response.code,
    system: response.system ? parseSystemInfo(distro, response.system) : undefined,
  };
}

export async function listLinuxProcesses(distro: string): Promise<LinuxSystemResult> {
  const response = await sendLinuxSystemRequest({ distro, action: 'processes' });
  return {
    ok: response.ok,
    error: response.error,
    code: response.code,
    processes: response.processes?.map(parseProcess),
  };
}

export async function killLinuxProcess(distro: string, pid: number): Promise<LinuxSystemResult> {
  const response = await sendLinuxSystemRequest({ distro, action: 'kill', pid });
  return {
    ok: response.ok,
    error: response.error,
    code: response.code,
    killedPid: response.killedPid,
  };
}

/**
 * Compute overall CPU utilization percent between two `/proc/stat` samples.
 * Returns null when there is no previous sample or no tick delta.
 */
export function computeLinuxCpuUsage(
  previous: readonly number[] | null | undefined,
  current: readonly number[],
): number | null {
  if (!previous || previous.length < 4) return null;
  const total = (ticks: readonly number[]): number => ticks.slice(0, 8).reduce((sum, value) => sum + value, 0);
  const idle = (ticks: readonly number[]): number => (ticks[3] ?? 0) + (ticks[4] ?? 0);
  const totalDelta = total(current) - total(previous);
  const idleDelta = idle(current) - idle(previous);
  if (totalDelta <= 0) return null;
  const usage = ((totalDelta - idleDelta) / totalDelta) * 100;
  return Math.max(0, Math.min(100, usage));
}

/** Standard Linux state letter helpers (R running, S sleeping, Z zombie...). */
export function describeLinuxProcessState(state: string): string {
  const first = (state || '').charAt(0).toUpperCase();
  switch (first) {
    case 'R':
      return 'Running';
    case 'S':
      return 'Sleeping';
    case 'D':
      return 'Disk wait';
    case 'T':
      return 'Stopped';
    case 'Z':
      return 'Zombie';
    case 'I':
      return 'Idle';
    default:
      return state || 'Unknown';
  }
}
