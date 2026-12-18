//! Pure helpers for the WryxPKG controller: timeouts, metadata shaping and
//! defensive sanitisation of companion responses.

import {
  ensurePaired,
  getStatus,
  initializeCompanion,
  isValidDebianPackageName,
  isValidLinuxDistroName,
  isSafeLinuxCliCommand,
  type LinuxInstalledRecord,
  type LinuxPackageInfo,
  type LinuxStorageInfo,
  type PackageInfo,
  type PackageMetadata,
  type PkgAction,
} from '../../system';
import type { AptUpdateItem, LinuxSearchItem } from './types';

export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message.slice(0, 2000);
  if (typeof error === 'string' && error) return error.slice(0, 2000);
  return 'Unknown error';
}

type TimedOutcome<T> =
  | { state: 'fulfilled'; value: T }
  | { state: 'rejected'; error: string }
  | { state: 'timeout' };

/** Race a promise against a timer without leaving an unhandled rejection. */
export function settleWithin<T>(promise: Promise<T>, timeoutMs: number): Promise<TimedOutcome<T>> {
  return new Promise((resolve) => {
    let done = false;
    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      resolve({ state: 'timeout' });
    }, timeoutMs);
    promise.then(
      (value) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve({ state: 'fulfilled', value });
      },
      (error) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve({ state: 'rejected', error: errorMessage(error) });
      },
    );
  });
}

const CONNECT_TIMEOUT_MS = 4500;
const PAIR_TIMEOUT_MS = 3500;

/**
 * Make sure the loopback WryxBridge is connected and paired. This only runs
 * when the user explicitly asks for a Linux operation. It never bypasses
 * pairing and never marks a connection as ready unless the client reports it.
 */
export async function ensureCompanionBridgeReady(): Promise<{ ok: boolean; error?: string }> {
  const current = getStatus();
  if (current.connected && current.paired) return { ok: true };

  if (!current.connected) {
    const secure = typeof window !== 'undefined' && window.location.protocol === 'https:';
    const init = await settleWithin(initializeCompanion({ secure }), CONNECT_TIMEOUT_MS);
    if (init.state === 'timeout') {
      const statusNow = getStatus();
      if (!statusNow.connected) {
        return {
          ok: false,
          error: 'Timed out connecting to the WryxBridge companion on this PC. Start the companion and retry.',
        };
      }
    } else if (init.state === 'rejected') {
      const statusNow = getStatus();
      if (!statusNow.connected) {
        return {
          ok: false,
          error:
            statusNow.lastError ??
            `${init.error}. Start the WryxBridge companion on this PC (pnpm start in companion/windows) and retry.`,
        };
      }
    }
  }

  const connected = getStatus();
  if (!connected.connected) {
    return {
      ok: false,
      error:
        connected.lastError ??
        'WryxBridge companion is not connected. Start the companion on this PC and retry.',
    };
  }
  if (connected.paired) return { ok: true };

  const pairing = await settleWithin(ensurePaired(), PAIR_TIMEOUT_MS);
  if (pairing.state === 'timeout') {
    const statusNow = getStatus();
    if (statusNow.connected && statusNow.paired) return { ok: true };
    return { ok: false, error: 'Timed out pairing with the WryxBridge companion' };
  }
  if (pairing.state === 'rejected') {
    return { ok: false, error: `WryxBridge pairing failed: ${pairing.error}` };
  }
  if (pairing.value.success) return { ok: true };
  return { ok: false, error: pairing.value.error ?? 'WryxBridge pairing failed' };
}

function boundedString(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, max);
}

export function metadataFromInstalled(pkg: PackageInfo): PackageMetadata {
  const manifest = pkg.manifest;
  return {
    id: manifest.id,
    name: manifest.name || manifest.id,
    version: manifest.version,
    description: manifest.description ?? '',
    longDescription: manifest.longDescription ?? manifest.description ?? '',
    publisher: manifest.publisher || 'Unknown publisher',
    icon: manifest.icon || 'apps',
    category: manifest.category || 'Other',
    homepage: manifest.homepage,
    license: manifest.license,
    screenshots: Array.isArray(manifest.screenshots) ? manifest.screenshots.slice(0, 8) : [],
    permissions: Array.isArray(manifest.permissions) ? [...manifest.permissions] : [],
    type: manifest.type,
    entryPoint: manifest.entryPoint,
    dependencies: Array.isArray(manifest.dependencies) ? [...manifest.dependencies] : [],
  };
}

export function fallbackMetadata(appId: string): PackageMetadata {
  return {
    id: appId,
    name: appId,
    version: 'unknown',
    description: 'This application is not present in the active catalog.',
    longDescription: 'This application is not present in the active catalog.',
    publisher: 'Unknown publisher',
    icon: 'apps',
    category: 'Other',
    screenshots: [],
    permissions: [],
    type: 'react',
    dependencies: [],
  };
}

export function actionLabel(action: PkgAction): string {
  switch (action) {
    case 'install':
      return 'Install';
    case 'update':
      return 'Update';
    case 'remove':
      return 'Remove';
    case 'upgrade':
      return 'Upgrade';
    case 'update_index':
      return 'Update APT index';
    case 'clean_cache':
      return 'Clean APT cache';
    default:
      return action;
  }
}

export function sanitizeLinuxPackageInfo(raw: unknown): LinuxPackageInfo | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const info = raw as Record<string, unknown>;
  if (typeof info.name !== 'string' || !isValidDebianPackageName(info.name)) return undefined;
  if (typeof info.version !== 'string' || !info.version.trim()) return undefined;
  const installedSizeKb =
    typeof info.installedSizeKb === 'number' && Number.isFinite(info.installedSizeKb) && info.installedSizeKb >= 0
      ? info.installedSizeKb
      : undefined;
  return {
    name: info.name,
    version: info.version.trim().slice(0, 80),
    description: typeof info.description === 'string' ? info.description.slice(0, 500) : '',
    section: boundedString(info.section, 100),
    maintainer: boundedString(info.maintainer, 200),
    homepage: boundedString(info.homepage, 500),
    depends: boundedString(info.depends, 2000),
    installedSizeKb,
    architecture: boundedString(info.architecture, 60),
    installed: info.installed === true,
    installedVersion: boundedString(info.installedVersion, 80),
  };
}

export function sanitizeLinuxStorage(raw: unknown): LinuxStorageInfo | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Record<string, unknown>;
  const fields = ['diskTotalBytes', 'diskUsedBytes', 'diskAvailableBytes', 'aptCacheBytes'] as const;
  for (const field of fields) {
    const value = data[field];
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null;
  }
  return {
    diskTotalBytes: data.diskTotalBytes as number,
    diskUsedBytes: data.diskUsedBytes as number,
    diskAvailableBytes: data.diskAvailableBytes as number,
    aptCacheBytes: data.aptCacheBytes as number,
  };
}

export function sanitizeInstalledRecords(raw: unknown, fallbackDistro: string): LinuxInstalledRecord[] {
  if (!Array.isArray(raw)) return [];
  const records: LinuxInstalledRecord[] = [];
  for (const entry of raw) {
    if (records.length >= 4000) break;
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;
    if (typeof item.name !== 'string' || !isValidDebianPackageName(item.name)) continue;
    records.push({
      distro: fallbackDistro,
      name: item.name,
      version: typeof item.version === 'string' ? item.version.slice(0, 80) : 'unknown',
      architecture: typeof item.architecture === 'string' ? item.architecture.slice(0, 40) : 'unknown',
      summary: typeof item.summary === 'string' ? item.summary.slice(0, 300) : '',
    });
  }
  return records;
}

export function sanitizeLinuxSearchResults(raw: unknown): LinuxSearchItem[] {
  if (!Array.isArray(raw)) return [];
  const items: LinuxSearchItem[] = [];
  for (const entry of raw) {
    if (items.length >= 200) break;
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;
    if (typeof item.name !== 'string' || !isValidDebianPackageName(item.name)) continue;
    items.push({
      name: item.name,
      description: typeof item.description === 'string' ? item.description.slice(0, 300) : '',
    });
  }
  return items;
}

export function sanitizeLinuxUpdates(raw: unknown): AptUpdateItem[] {
  if (!Array.isArray(raw)) return [];
  const items: AptUpdateItem[] = [];
  const seen = new Set<string>();
  for (const entry of raw) {
    if (items.length >= 200) break;
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;
    if (typeof item.name !== 'string' || !isValidDebianPackageName(item.name) || seen.has(item.name)) continue;
    if (typeof item.currentVersion !== 'string' || typeof item.candidateVersion !== 'string') continue;
    seen.add(item.name);
    items.push({
      name: item.name,
      currentVersion: item.currentVersion.slice(0, 80),
      candidateVersion: item.candidateVersion.slice(0, 80),
    });
  }
  return items;
}

export function sanitizeLinuxSources(raw: unknown): Array<{ file: string; line: string }> {
  if (!Array.isArray(raw)) return [];
  const sources: Array<{ file: string; line: string }> = [];
  for (const entry of raw) {
    if (sources.length >= 200) break;
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;
    if (typeof item.file !== 'string' || !item.file.startsWith('/etc/apt/')) continue;
    if (typeof item.line !== 'string') continue;
    const line = item.line.trim().slice(0, 500);
    if (!line) continue;
    sources.push({ file: item.file.slice(0, 300), line });
  }
  return sources;
}

export interface SanitizedResolvedLinuxApp {
  packageName: string;
  installed: boolean;
  cliCommand?: string;
  desktopId?: string;
  guiSupported: boolean;
  wslgAvailable: boolean;
}

const DESKTOP_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._+-]{0,127}$/;

export function sanitizeResolvedLinuxApp(raw: unknown): SanitizedResolvedLinuxApp | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Record<string, unknown>;
  if (typeof data.packageName !== 'string' || !isValidDebianPackageName(data.packageName)) return null;
  const cliCommand =
    typeof data.cliCommand === 'string' && isSafeLinuxCliCommand(data.cliCommand) ? data.cliCommand : undefined;
  const desktopId =
    typeof data.desktopId === 'string' && DESKTOP_ID_PATTERN.test(data.desktopId) ? data.desktopId : undefined;
  return {
    packageName: data.packageName,
    installed: data.installed === true,
    cliCommand,
    desktopId,
    guiSupported: data.guiSupported === true && Boolean(desktopId),
    wslgAvailable: data.wslgAvailable === true,
  };
}

export function linuxDistroIsValid(distro: unknown): distro is string {
  return isValidLinuxDistroName(distro);
}
