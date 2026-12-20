//! Linux Applications service (Ubuntu WSL2 via WryxBridge/WryxSH)
//!
//! High-level wrapper around the companion's allowlisted APT bridge. Every
//! request is validated here and again in the companion; no shell command is
//! ever assembled in the browser. Credentials are accepted only as one-time
//! function arguments and are never stored in settings, history or logs.

import {
  ensurePaired,
  listWslDistros,
  sendLinuxPackageRequest,
  sendWslGuiRequest,
  type LinuxPackageAction,
  type LinuxPackageBridgeRequest,
  type LinuxPackageBridgeResponse,
  type LinuxPackageEnvironment,
  type WslDistro,
  type WslListResult,
  type WslGuiBridgeResponse,
} from './companion';
import { readStoredJson, writeStoredJson } from './store';
import { addAuditEntry } from './security';

export type { LinuxPackageEnvironment };

const LINUX_SETTINGS_KEY = 'wryxos-linux-settings-v1';
const DEBIAN_PACKAGE_PATTERN = /^[a-z0-9][a-z0-9+.-]{0,63}$/;
const APT_QUERY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 ._+-]{0,63}$/;
const DISTRO_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const QUERY_TIMEOUT_MS = 30_000;
const CHANGE_TIMEOUT_MS = 10 * 60 * 1000;

export interface LinuxSettings {
  defaultDistro: string | null;
  checkUpdatesOnOpen: boolean;
}

export function isValidDebianPackageName(name: unknown): name is string {
  return typeof name === 'string' && DEBIAN_PACKAGE_PATTERN.test(name);
}

export function isValidAptQuery(query: unknown): query is string {
  return typeof query === 'string' && APT_QUERY_PATTERN.test(query.trim());
}

/** Executable basenames extracted from dpkg file lists are plain names. */
export function isSafeLinuxCliCommand(command: unknown): command is string {
  return typeof command === 'string' && /^[A-Za-z0-9][A-Za-z0-9._+-]{0,63}$/.test(command);
}

export function isValidLinuxDistroName(name: unknown): name is string {
  return typeof name === 'string' && DISTRO_NAME_PATTERN.test(name);
}

export function getLinuxSettings(): LinuxSettings {
  const stored = readStoredJson<Partial<LinuxSettings>>(LINUX_SETTINGS_KEY, {});
  return {
    defaultDistro:
      typeof stored.defaultDistro === 'string' && isValidLinuxDistroName(stored.defaultDistro)
        ? stored.defaultDistro
        : null,
    checkUpdatesOnOpen: stored.checkUpdatesOnOpen === true,
  };
}

export function saveLinuxSettings(patch: Partial<LinuxSettings>): LinuxSettings {
  const current = getLinuxSettings();
  const next: LinuxSettings = {
    defaultDistro:
      patch.defaultDistro === undefined
        ? current.defaultDistro
        : patch.defaultDistro && isValidLinuxDistroName(patch.defaultDistro)
          ? patch.defaultDistro
          : null,
    checkUpdatesOnOpen:
      patch.checkUpdatesOnOpen === undefined ? current.checkUpdatesOnOpen : patch.checkUpdatesOnOpen === true,
  };
  writeStoredJson(LINUX_SETTINGS_KEY, next);
  return next;
}

/** Pick the Ubuntu distribution, honoring an explicit selection then saved default. */
export function selectUbuntuDistro(
  distros: WslDistro[],
  preferred?: string | null,
): WslDistro | null {
  if (distros.length === 0) return null;
  const explicit = preferred && isValidLinuxDistroName(preferred)
    ? distros.find((distro) => distro.name === preferred)
    : undefined;
  if (explicit) return explicit;
  const saved = getLinuxSettings().defaultDistro;
  const savedMatch = saved ? distros.find((distro) => distro.name === saved) : undefined;
  if (savedMatch) return savedMatch;
  const ubuntuNamed = distros.find((distro) => /ubuntu/i.test(distro.name));
  if (ubuntuNamed) return ubuntuNamed;
  return distros.find((distro) => distro.isDefault) ?? distros[0];
}

export interface LinuxEnvironmentReport {
  companionConnected: boolean;
  paired: boolean;
  wsl: WslListResult;
  distros: WslDistro[];
  distro: string | null;
  environment?: LinuxPackageEnvironment;
  error?: string;
}

/** Detect WSL, choose Ubuntu and inspect its real package environment. */
export async function detectLinuxEnvironment(preferredDistro?: string | null): Promise<LinuxEnvironmentReport> {
  const wsl = await listWslDistros();
  if (!wsl.available) {
    return {
      companionConnected: false,
      paired: false,
      wsl,
      distros: [],
      distro: null,
      error: wsl.error ?? 'WSL is not available through WryxBridge',
    };
  }
  const selected = selectUbuntuDistro(wsl.distros, preferredDistro);
  if (!selected) {
    return {
      companionConnected: true,
      paired: true,
      wsl,
      distros: wsl.distros,
      distro: null,
      error: wsl.distros.length === 0
        ? 'No WSL distributions are installed'
        : 'No Ubuntu distribution was found among the installed WSL distributions',
    };
  }

  const response = await sendLinuxPackageRequest(
    { distro: selected.name, action: 'system_info' },
    QUERY_TIMEOUT_MS,
  );
  if (!response.ok || !response.environment) {
    return {
      companionConnected: true,
      paired: true,
      wsl,
      distros: wsl.distros,
      distro: selected.name,
      error: response.error ?? 'Unable to inspect the Ubuntu package environment',
    };
  }
  return {
    companionConnected: true,
    paired: true,
    wsl,
    distros: wsl.distros,
    distro: selected.name,
    environment: response.environment,
  };
}

export async function searchAptPackages(distro: string, query: string): Promise<LinuxPackageBridgeResponse> {
  if (!isValidLinuxDistroName(distro)) return { ok: false, action: 'search', distro, error: 'Invalid distribution name' };
  if (!isValidAptQuery(query)) return { ok: false, action: 'search', distro, error: 'Invalid package search query' };
  return sendLinuxPackageRequest({ distro, action: 'search', query: query.trim() }, QUERY_TIMEOUT_MS);
}

export async function getAptPackageInfo(distro: string, packageName: string): Promise<LinuxPackageBridgeResponse> {
  if (!isValidLinuxDistroName(distro)) return { ok: false, action: 'info', distro, error: 'Invalid distribution name' };
  if (!isValidDebianPackageName(packageName)) return { ok: false, action: 'info', distro, error: 'Invalid package name' };
  return sendLinuxPackageRequest({ distro, action: 'info', packageName }, QUERY_TIMEOUT_MS);
}

export async function listInstalledAptPackages(distro: string): Promise<LinuxPackageBridgeResponse> {
  if (!isValidLinuxDistroName(distro)) return { ok: false, action: 'list_installed', distro, error: 'Invalid distribution name' };
  return sendLinuxPackageRequest({ distro, action: 'list_installed' }, QUERY_TIMEOUT_MS);
}

export async function listAptUpdates(distro: string): Promise<LinuxPackageBridgeResponse> {
  if (!isValidLinuxDistroName(distro)) return { ok: false, action: 'list_updates', distro, error: 'Invalid distribution name' };
  return sendLinuxPackageRequest({ distro, action: 'list_updates' }, QUERY_TIMEOUT_MS);
}

export async function checkLinuxSudo(distro: string, password?: string): Promise<LinuxPackageBridgeResponse> {
  if (!isValidLinuxDistroName(distro)) return { ok: false, action: 'check_sudo', distro, error: 'Invalid distribution name' };
  return sendLinuxPackageRequest({ distro, action: 'check_sudo', password }, QUERY_TIMEOUT_MS);
}

export async function resolveLinuxApplication(distro: string, packageName: string): Promise<LinuxPackageBridgeResponse> {
  if (!isValidLinuxDistroName(distro)) return { ok: false, action: 'resolve', distro, error: 'Invalid distribution name' };
  if (!isValidDebianPackageName(packageName)) return { ok: false, action: 'resolve', distro, error: 'Invalid package name' };
  return sendLinuxPackageRequest({ distro, action: 'resolve', packageName }, QUERY_TIMEOUT_MS);
}

export async function launchLinuxGuiApplication(distro: string, packageName: string): Promise<LinuxPackageBridgeResponse> {
  if (!isValidLinuxDistroName(distro)) return { ok: false, action: 'launch_gui', distro, error: 'Invalid distribution name' };
  if (!isValidDebianPackageName(packageName)) return { ok: false, action: 'launch_gui', distro, error: 'Invalid package name' };
  const response = await sendLinuxPackageRequest({ distro, action: 'launch_gui', packageName }, QUERY_TIMEOUT_MS);
  addAuditEntry('linux_package_launch_gui', `${distro}:${packageName}`, response.ok ? 'allowed' : 'error', {
    launchId: response.launchId,
    desktopId: response.desktopId,
    status: response.launch?.status,
    error: response.error,
  });
  return response;
}

/** Real WSLg desktop-entry discovery (list / launch / status / stop). */
export async function listLinuxGuiDesktopEntries(distro: string): Promise<WslGuiBridgeResponse> {
  if (!isValidLinuxDistroName(distro)) {
    return { ok: false, action: 'list', distro, error: 'Invalid distribution name', code: 'invalid' };
  }
  return sendWslGuiRequest({ distro, action: 'list' }, QUERY_TIMEOUT_MS);
}

export async function launchLinuxDesktopEntry(
  distro: string,
  desktopId: string,
  packageName?: string,
): Promise<WslGuiBridgeResponse> {
  if (!isValidLinuxDistroName(distro)) {
    return { ok: false, action: 'launch', distro, error: 'Invalid distribution name', code: 'invalid' };
  }
  if (typeof desktopId !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(desktopId)) {
    return { ok: false, action: 'launch', distro, error: 'Invalid desktop entry id', code: 'invalid' };
  }
  const response = await sendWslGuiRequest(
    { distro, action: 'launch', desktopId, ...(packageName ? { packageName } : {}) },
    QUERY_TIMEOUT_MS,
  );
  addAuditEntry('linux_gui_launch', `${distro}:${desktopId}`, response.ok ? 'allowed' : 'error', {
    launchId: response.launchId,
    status: response.launch?.status,
    code: response.code,
  });
  return response;
}

export async function getLinuxGuiLaunches(distro: string): Promise<WslGuiBridgeResponse> {
  if (!isValidLinuxDistroName(distro)) {
    return { ok: false, action: 'status', distro, error: 'Invalid distribution name', code: 'invalid' };
  }
  return sendWslGuiRequest({ distro, action: 'status' }, QUERY_TIMEOUT_MS);
}

export async function stopLinuxGuiLaunch(distro: string, launchId: string): Promise<WslGuiBridgeResponse> {
  if (!isValidLinuxDistroName(distro)) {
    return { ok: false, action: 'stop', distro, error: 'Invalid distribution name', code: 'invalid' };
  }
  if (typeof launchId !== 'string' || !/^[A-Za-z0-9-]{1,128}$/.test(launchId)) {
    return { ok: false, action: 'stop', distro, error: 'Invalid launch id', code: 'invalid' };
  }
  return sendWslGuiRequest({ distro, action: 'stop', launchId }, QUERY_TIMEOUT_MS);
}

type PrivilegedAction = 'install' | 'remove' | 'upgrade' | 'update_index' | 'clean_cache';

async function runPrivilegedAction(
  distro: string,
  action: PrivilegedAction,
  packageName: string | undefined,
  password?: string,
  signal?: AbortSignal,
): Promise<LinuxPackageBridgeResponse> {
  if (!isValidLinuxDistroName(distro)) return { ok: false, action, distro, error: 'Invalid distribution name' };
  if (action !== 'update_index' && action !== 'clean_cache' && !isValidDebianPackageName(packageName)) {
    return { ok: false, action, distro, error: 'Invalid package name' };
  }
  const request: LinuxPackageBridgeRequest = {
    distro,
    action,
    ...(packageName ? { packageName } : {}),
    ...(password !== undefined ? { password } : {}),
  };
  const response = await sendLinuxPackageRequest(request, CHANGE_TIMEOUT_MS, { signal });
  if (response.ok) {
    addAuditEntry(`linux_package_${action}`, `${distro}:${packageName ?? 'apt-index'}`, 'allowed', {
      version: response.installedVersion,
    });
  } else if (!response.authRequired) {
    addAuditEntry(`linux_package_${action}`, `${distro}:${packageName ?? 'apt-index'}`, 'error', {
      error: response.error,
    });
  }
  return response;
}

export interface LinuxActionResult extends LinuxPackageBridgeResponse {
  logs: string[];
}

export function linuxLogsFromResponse(response: LinuxPackageBridgeResponse): string[] {
  const logs: string[] = [];
  if (response.stdout?.trim()) logs.push(response.stdout.trim());
  if (response.stderr?.trim()) logs.push(response.stderr.trim());
  if (response.error && !response.stderr?.includes(response.error)) {
    logs.push(response.error);
  }
  return logs.slice(-20).map((entry) => entry.slice(-4000));
}

export async function installAptPackage(distro: string, packageName: string, password?: string, signal?: AbortSignal): Promise<LinuxActionResult> {
  const response = await runPrivilegedAction(distro, 'install', packageName, password, signal);
  return { ...response, logs: linuxLogsFromResponse(response) };
}

export async function removeAptPackage(distro: string, packageName: string, password?: string, signal?: AbortSignal): Promise<LinuxActionResult> {
  const response = await runPrivilegedAction(distro, 'remove', packageName, password, signal);
  return { ...response, logs: linuxLogsFromResponse(response) };
}

export async function upgradeAptPackage(distro: string, packageName: string, password?: string, signal?: AbortSignal): Promise<LinuxActionResult> {
  const response = await runPrivilegedAction(distro, 'upgrade', packageName, password, signal);
  return { ...response, logs: linuxLogsFromResponse(response) };
}

export async function updateAptIndex(distro: string, password?: string, signal?: AbortSignal): Promise<LinuxActionResult> {
  const response = await runPrivilegedAction(distro, 'update_index', undefined, password, signal);
  return { ...response, logs: linuxLogsFromResponse(response) };
}

export async function cleanAptCache(distro: string, password?: string, signal?: AbortSignal): Promise<LinuxActionResult> {
  const response = await runPrivilegedAction(distro, 'clean_cache', undefined, password, signal);
  return { ...response, logs: linuxLogsFromResponse(response) };
}

export async function getLinuxStorageInfo(distro: string): Promise<LinuxPackageBridgeResponse> {
  if (!isValidLinuxDistroName(distro)) return { ok: false, action: 'storage_info', distro, error: 'Invalid distribution name' };
  return sendLinuxPackageRequest({ distro, action: 'storage_info' }, QUERY_TIMEOUT_MS);
}

/** Read-only list of configured APT repository entries (never modified). */
export async function listAptSources(distro: string): Promise<LinuxPackageBridgeResponse> {
  if (!isValidLinuxDistroName(distro)) return { ok: false, action: 'list_sources', distro, error: 'Invalid distribution name' };
  return sendLinuxPackageRequest({ distro, action: 'list_sources' }, QUERY_TIMEOUT_MS);
}

/** Run a validated Linux package action (internal/testing helper). */
export async function runLinuxPackageAction(
  request: LinuxPackageBridgeRequest,
  timeoutMs = QUERY_TIMEOUT_MS,
): Promise<LinuxPackageBridgeResponse> {
  return sendLinuxPackageRequest(request, timeoutMs);
}

/** Ensure pairing exists, used before presenting the Linux tab from a fresh tab. */
export async function ensureLinuxBridgePairing(): Promise<{ success: boolean; error?: string }> {
  const result = await ensurePaired();
  return { success: result.success, error: result.error };
}

export type { LinuxPackageAction };
