//! WryxOS Package Manager (WryxPKG)
//!
//! WryxOS packages are plain WryxFS directories with a manifest plus content
//! files. The catalog is bundled with the app and an optional remote JSON
//! registry can be configured with `VITE_WRYXPKG_REGISTRY_URL`; if the remote
//! registry is unavailable the bundled catalog is used as a fallback. Every
//! install is hashed with SHA-256, and packages are reported as unsigned
//! instead of being presented as verified (no trusted signing key is built in).

import { appManager, AppManifest, AppType } from './applications';
import * as fs from './fs';
import { readStoredJson, writeStoredJson } from './store';
import { getBuiltinCatalogSources } from './packageCatalog';

/** Installation lifecycle states shared by WryxPKG's unified queue. */
export type PackageLifecycleStage =
  | 'Waiting'
  | 'Preparing'
  | 'Downloading'
  | 'Installing'
  | 'Configuring'
  | 'Completed'
  | 'Failed'
  | 'Cancelled';

export interface PackageManifest extends AppManifest {
  dependencies: string[]; // package IDs
  peerDependencies?: string[];
  repository?: string;
  license?: string;
  keywords?: string[];
  author?: string;
  homepage?: string;
  publisher?: string;
  category?: string;
  longDescription?: string;
  screenshots?: string[];
  checksum?: string; // SHA-256 hex of the packaged content
  signature?: string; // reserved; no signing key is configured in this build
  minSystemVersion?: string;
  provides?: string[]; // virtual packages this provides
  conflicts?: string[]; // packages this conflicts with
}

/** Metadata used by the WryxPKG catalog and details views. */
export interface PackageMetadata {
  id: string;
  name: string;
  version: string;
  description: string;
  longDescription: string;
  publisher: string;
  icon: string;
  category: string;
  homepage?: string;
  license?: string;
  screenshots: string[];
  permissions: string[];
  type: PackageAppType;
  entryPoint?: string;
  dependencies: string[];
}

export type PackageAppType = AppType;

export type PackageSignatureStatus = 'unsigned' | 'verified' | 'invalid';

export interface PackageInfo {
  manifest: PackageManifest;
  installedAt: number;
  updatedAt: number;
  enabled: boolean;
  installPath: string; // virtual path in WryxOS filesystem
  files: string[]; // list of installed file paths
  /** True only when the installed bytes re-hash to the recorded checksum. */
  verified: boolean;
  checksum: string;
  signatureStatus: PackageSignatureStatus;
}

export interface PackageFile {
  path: string;
  content: string;
}

export type PackageRegistrySource = 'bundled' | 'remote';

export interface PackageRegistryEntry {
  name: string;
  version: string;
  description: string;
  /** Whether the entry came from the bundled catalog or a remote registry. */
  source: PackageRegistrySource;
  files: PackageFile[];
  dependencies: string[];
  publishedAt: number;
  size: number;
  /** Optional expected SHA-256 of the bundled content. */
  checksum?: string;
  signature?: string;
}

export interface PackageRegistryStatus {
  source: PackageRegistrySource;
  url: string | null;
  lastError: string | null;
}

export interface InstallOptions {
  force?: boolean;
  skipDependencies?: boolean;
  dryRun?: boolean;
  /** Called at real lifecycle boundaries (never for simulated progress). */
  onStage?: (stage: PackageLifecycleStage, detail?: string) => void;
  /** Cooperative cancellation between async steps; apt-style operations ignore it once started. */
  signal?: AbortSignal;
}

export interface InstallResult {
  success: boolean;
  packageId: string;
  version: string;
  installedDependencies: string[];
  warnings: string[];
  error?: string;
}

export interface PackageSearchResult {
  packages: PackageRegistryEntry[];
  total: number;
  page: number;
  pageSize: number;
}

export interface WryxPkgStorageSummary {
  packages: number;
  files: number;
  bytes: number;
}

export interface PackageUpdateInfo {
  packageId: string;
  name: string;
  installedVersion: string;
  latestVersion: string;
  entry: PackageRegistryEntry;
}

const INSTALLED_DB = 'wryxos-packages-installed-v1';
const BUNDLED_REGISTRY_SOURCE = 'bundled' as const;
const REMOTE_REGISTRY_TIMEOUT_MS = 8000;
const REGISTRY_CACHE_TTL_MS = 60_000;
const BUNDLED_CACHE_TTL_MS = 15_000;
const MAX_REGISTRY_ENTRIES = 500;
const MAX_PACKAGE_FILES = 200;
const MAX_PACKAGE_BYTES = 5 * 1024 * 1024;
const MAX_SCREENSHOTS = 8;
const PACKAGE_NAME_PATTERN = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const PACKAGE_VERSION_PATTERN = /^[0-9A-Za-z][0-9A-Za-z.+-]{0,63}$/;
const PACKAGE_FILE_SEGMENT_PATTERN = /^[A-Za-z0-9._@+-]+$/;
const CHECKSUM_PATTERN = /^[a-f0-9]{64}$/i;
const ICON_NAME_PATTERN = /^[a-z][a-z0-9_]{0,39}$/;
const PERMISSION_PATTERN = /^[a-z][a-z0-9]*(?:\.[a-z][a-z0-9]*){1,2}$/;
const HOME_PAGE_PATTERN = /^https?:\/\//i;
const APP_TYPES: readonly PackageAppType[] = ['react', 'html', 'wasm', 'worker'];

let installedCache: Map<string, PackageInfo> | null = null;
let remoteRegistryError: string | null = null;
let registryCache: {
  entries: PackageRegistryEntry[];
  source: PackageRegistrySource;
  fetchedAt: number;
} | null = null;

class CancelledInstallError extends Error {
  constructor() {
    super('Installation cancelled');
    this.name = 'CancelledInstallError';
  }
}

export function isValidPackageId(name: unknown): name is string {
  return typeof name === 'string' && PACKAGE_NAME_PATTERN.test(name);
}

/** Read the optional remote registry URL from Vite env, accepting http(s) only. */
export function getRemoteRegistryUrl(): string | null {
  try {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    const raw = env?.VITE_WRYXPKG_REGISTRY_URL;
    if (typeof raw !== 'string' || !raw.trim()) return null;
    const url = new URL(raw.trim());
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    return url.toString();
  } catch {
    return null;
  }
}

function loadInstalledPackages(): Map<string, PackageInfo> {
  if (installedCache) return installedCache;

  const stored = readStoredJson<Record<string, PackageInfo>>(INSTALLED_DB, {});
  const map = new Map<string, PackageInfo>();

  for (const [id, info] of Object.entries(stored)) {
    if (!info || typeof info !== 'object') continue;
    const candidate = info as PackageInfo;
    if (!candidate.manifest || typeof candidate.manifest.id !== 'string') continue;
    map.set(id, {
      ...candidate,
      checksum: typeof candidate.checksum === 'string' ? candidate.checksum : '',
      signatureStatus:
        candidate.signatureStatus === 'verified' || candidate.signatureStatus === 'invalid'
          ? candidate.signatureStatus
          : 'unsigned',
      verified: candidate.verified === true,
    });
  }

  installedCache = map;
  return map;
}

function saveInstalledPackages(map: Map<string, PackageInfo>): void {
  installedCache = map;
  writeStoredJson(INSTALLED_DB, Object.fromEntries(map));
}

/** Real SHA-256 over UTF-8 bytes. Requires a secure context (https/localhost). */
export async function sha256Hex(content: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('SHA-256 is unavailable: crypto.subtle needs a secure context (https or localhost)');
  }
  const digest = await subtle.digest('SHA-256', new TextEncoder().encode(content));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function bundleContent(files: PackageFile[]): string {
  return files.map((file) => `### ${file.path}\n${file.content}`).join('\n');
}

function bundleBytes(files: PackageFile[]): number {
  return new TextEncoder().encode(bundleContent(files)).length;
}

function isSafePackageFilePath(path: string): boolean {
  if (!path || path.length > 200 || path.includes('\\') || path.startsWith('/')) return false;
  return path.split('/').every(
    (segment) =>
      segment.length > 0 &&
      segment !== '.' &&
      segment !== '..' &&
      PACKAGE_FILE_SEGMENT_PATTERN.test(segment),
  );
}

/**
 * Validate and normalize one registry entry. Untrusted remote entries never
 * choose their own source, size or publishedAt defaults, and any path that
 * could escape the package install directory is rejected.
 */
export function sanitizeRegistryEntry(
  raw: unknown,
  source: PackageRegistrySource,
): PackageRegistryEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const entry = raw as Record<string, unknown>;

  if (typeof entry.name !== 'string' || !PACKAGE_NAME_PATTERN.test(entry.name)) return null;
  if (typeof entry.version !== 'string' || !PACKAGE_VERSION_PATTERN.test(entry.version)) return null;
  if (typeof entry.description !== 'string' || entry.description.length > 500) return null;
  if (!Array.isArray(entry.files) || entry.files.length === 0 || entry.files.length > MAX_PACKAGE_FILES) {
    return null;
  }

  const files: PackageFile[] = [];
  let totalBytes = 0;
  for (const rawFile of entry.files) {
    if (!rawFile || typeof rawFile !== 'object') return null;
    const file = rawFile as Record<string, unknown>;
    if (typeof file.path !== 'string' || !isSafePackageFilePath(file.path)) return null;
    if (typeof file.content !== 'string') return null;
    totalBytes += new TextEncoder().encode(file.content).byteLength;
    if (totalBytes > MAX_PACKAGE_BYTES) return null;
    files.push({ path: file.path, content: file.content });
  }

  let dependencies: string[] = [];
  if (entry.dependencies !== undefined) {
    if (!Array.isArray(entry.dependencies)) return null;
    if (entry.dependencies.length > 64) return null;
    dependencies = [];
    for (const dep of entry.dependencies) {
      if (typeof dep !== 'string' || dep.length === 0 || dep.length > 128) return null;
      dependencies.push(dep);
    }
  }

  let checksum: string | undefined;
  if (entry.checksum !== undefined) {
    if (typeof entry.checksum !== 'string' || !CHECKSUM_PATTERN.test(entry.checksum)) return null;
    checksum = entry.checksum.toLowerCase();
  }

  let signature: string | undefined;
  if (entry.signature !== undefined) {
    if (typeof entry.signature !== 'string' || entry.signature.length === 0 || entry.signature.length > 8192) {
      return null;
    }
    signature = entry.signature;
  }

  const publishedAt =
    typeof entry.publishedAt === 'number' && Number.isFinite(entry.publishedAt)
      ? entry.publishedAt
      : 0;

  return {
    name: entry.name,
    version: entry.version,
    description: entry.description,
    source,
    files,
    dependencies,
    publishedAt,
    size: bundleBytes(files),
    checksum,
    signature,
  };
}

/** Validate a remote registry payload (a JSON array or `{ packages: [...] }`). */
export function parseRemoteRegistryPayload(payload: unknown): PackageRegistryEntry[] {
  const list = Array.isArray(payload)
    ? payload
    : payload && typeof payload === 'object' && Array.isArray((payload as { packages?: unknown }).packages)
      ? (payload as { packages: unknown[] }).packages
      : null;
  if (!list) {
    throw new Error('Remote registry response must be a JSON array or { packages: [...] }');
  }
  if (list.length > MAX_REGISTRY_ENTRIES) {
    throw new Error(`Remote registry has too many entries (max ${MAX_REGISTRY_ENTRIES})`);
  }

  const entries: PackageRegistryEntry[] = [];
  const seen = new Set<string>();
  let rejected = 0;
  for (const raw of list) {
    const entry = sanitizeRegistryEntry(raw, 'remote');
    if (!entry) {
      rejected += 1;
      continue;
    }
    const key = `${entry.name}@${entry.version}`;
    if (seen.has(key)) {
      rejected += 1;
      continue;
    }
    seen.add(key);
    entries.push(entry);
  }
  if (rejected > 0) {
    console.warn(`WryxPKG: ignored ${rejected} invalid or duplicate remote registry entries`);
  }
  if (list.length > 0 && entries.length === 0) {
    throw new Error('Remote registry contained no valid package entries');
  }
  return entries;
}

function getEntryManifestFile(entry: PackageRegistryEntry): PackageFile | undefined {
  return entry.files.find((file) => file.path === 'manifest.json');
}

function parseEntryManifest(
  entry: PackageRegistryEntry,
): { ok: true; data: Record<string, unknown> } | { ok: false; error: string } {
  const file = getEntryManifestFile(entry);
  if (!file) return { ok: false, error: 'Package is missing manifest.json' };
  let parsed: unknown;
  try {
    parsed = JSON.parse(file.content);
  } catch {
    return { ok: false, error: 'Package manifest.json is not valid JSON' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Package manifest.json must contain a JSON object' };
  }
  return { ok: true, data: parsed as Record<string, unknown> };
}

function readBoundedString(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, max);
}

function readScreenshots(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const shots: string[] = [];
  for (const raw of value) {
    if (shots.length >= MAX_SCREENSHOTS) break;
    if (typeof raw !== 'string') continue;
    const url = raw.trim();
    if (!url || url.length > 20000) continue;
    if (
      /^data:image\/(?:svg\+xml|png|jpe?g|webp|gif);/i.test(url) ||
      /^https?:\/\//i.test(url) ||
      url.startsWith('/')
    ) {
      shots.push(url);
    }
  }
  return shots;
}

function readStringList(value: unknown, maxItems = 32): string[] | undefined {
  if (!Array.isArray(value) || value.length > maxItems) return undefined;
  const items: string[] = [];
  for (const raw of value) {
    if (typeof raw !== 'string' || raw.length === 0 || raw.length > 128) return undefined;
    items.push(raw);
  }
  return items;
}

function readAppType(value: unknown): PackageAppType | undefined {
  return typeof value === 'string' && (APP_TYPES as readonly string[]).includes(value)
    ? (value as PackageAppType)
    : undefined;
}

/**
 * Display metadata derived from a registry entry's bundled manifest.json.
 * Malformed optional fields are replaced with safe defaults; installation
 * performs strict validation separately so a broken package cannot install.
 */
export function getRegistryMetadata(entry: PackageRegistryEntry): PackageMetadata {
  const parsed = parseEntryManifest(entry);
  const data: Record<string, unknown> = parsed.ok ? parsed.data : {};
  const iconRaw = readBoundedString(data.icon, 40);
  const homepageRaw = readBoundedString(data.homepage, 500);
  const entryPointRaw = readBoundedString(data.entryPoint, 200);
  return {
    id: entry.name,
    name: readBoundedString(data.name, 120) ?? entry.name,
    version: entry.version,
    description: readBoundedString(data.description, 500) ?? entry.description,
    longDescription:
      readBoundedString(data.longDescription, 4000) ??
      readBoundedString(data.description, 500) ??
      entry.description,
    publisher: readBoundedString(data.publisher, 120) ?? 'Unknown publisher',
    icon: iconRaw && ICON_NAME_PATTERN.test(iconRaw) ? iconRaw : 'apps',
    category: readBoundedString(data.category, 60) ?? 'Other',
    homepage: homepageRaw && HOME_PAGE_PATTERN.test(homepageRaw) ? homepageRaw : undefined,
    license: readBoundedString(data.license, 80),
    screenshots: readScreenshots(data.screenshots),
    permissions: readStringList(data.permissions)?.filter((perm) => PERMISSION_PATTERN.test(perm)) ?? [],
    type: readAppType(data.type) ?? 'react',
    entryPoint: entryPointRaw && isSafePackageFilePath(entryPointRaw) ? entryPointRaw : undefined,
    dependencies: [...entry.dependencies],
  };
}

function buildManifestFromEntry(
  entry: PackageRegistryEntry,
): { manifest?: PackageManifest; error?: string } {
  if (!isValidPackageId(entry.name)) return { error: 'Invalid package name' };
  const parsed = parseEntryManifest(entry);
  if (!parsed.ok) return { error: parsed.error };
  const data = parsed.data;

  if (typeof data.id !== 'string' || !isValidPackageId(data.id)) {
    return { error: 'Package manifest.json must declare a valid id' };
  }
  if (data.id !== entry.name) {
    return { error: `Package manifest id (${data.id}) does not match registry name (${entry.name})` };
  }
  if (typeof data.version !== 'string' || !PACKAGE_VERSION_PATTERN.test(data.version)) {
    return { error: 'Package manifest.json must declare a valid version' };
  }
  if (data.version !== entry.version) {
    return { error: 'Package manifest version does not match the registry entry' };
  }
  const name = readBoundedString(data.name, 120);
  if (!name) return { error: 'Package manifest.json must declare a name' };
  const type = readAppType(data.type);
  if (!type) {
    return { error: 'Package manifest.json must declare an application type (react, html, wasm or worker)' };
  }
  if (typeof data.entryPoint !== 'string' || !isSafePackageFilePath(data.entryPoint)) {
    return { error: 'Package manifest.json must declare a safe entryPoint' };
  }
  const entryPoint = data.entryPoint;
  if (entryPoint === 'manifest.json' || !entry.files.some((file) => file.path === entryPoint)) {
    return { error: `Entry point ${entryPoint} is not present in the package files` };
  }

  let permissions: string[] = [];
  if (data.permissions !== undefined) {
    if (!Array.isArray(data.permissions) || data.permissions.length > 32) {
      return { error: 'Package manifest.json has an invalid permissions list' };
    }
    for (const raw of data.permissions) {
      if (typeof raw !== 'string' || !PERMISSION_PATTERN.test(raw)) {
        return { error: 'Package manifest.json has an invalid permission name' };
      }
      if (!permissions.includes(raw)) permissions.push(raw);
    }
  }

  const iconRaw = readBoundedString(data.icon, 40);
  const homepageRaw = readBoundedString(data.homepage, 500);
  const description = readBoundedString(data.description, 500) ?? entry.description;
  const manifest: PackageManifest = {
    id: entry.name,
    name,
    version: entry.version,
    description,
    longDescription: readBoundedString(data.longDescription, 4000),
    icon: iconRaw && ICON_NAME_PATTERN.test(iconRaw) ? iconRaw : 'apps',
    entryPoint,
    type,
    permissions,
    storageQuota: entry.size,
    publisher: readBoundedString(data.publisher, 120) ?? 'Unknown publisher',
    category: readBoundedString(data.category, 60) ?? 'Other',
    license: readBoundedString(data.license, 80),
    homepage: homepageRaw && HOME_PAGE_PATTERN.test(homepageRaw) ? homepageRaw : undefined,
    screenshots: readScreenshots(data.screenshots),
    repository:
      entry.source === 'remote' && getRemoteRegistryUrl()
        ? getRemoteRegistryUrl()!
        : 'bundled://wryxos-pkg',
    dependencies: [...entry.dependencies],
    author: readBoundedString(data.author, 120),
    conflicts: readStringList(data.conflicts),
  };
  return { manifest };
}

function getBuiltinRegistry(): PackageRegistryEntry[] {
  const publishedAt = Date.parse('2026-01-01T00:00:00Z');
  return getBuiltinCatalogSources().map((source) => ({
    name: source.name,
    version: source.version,
    description: source.description,
    source: BUNDLED_REGISTRY_SOURCE,
    files: source.files.map((file) => ({ path: file.path, content: file.content })),
    dependencies: [...source.dependencies],
    publishedAt,
    size: bundleBytes(source.files),
  }));
}

/** Drop cached catalog metadata, e.g. after the user presses Refresh or changes sources. */
export function clearRegistryCache(): void {
  registryCache = null;
}

/** Where the last/next catalog lookup comes from (configured source before the first lookup). */
export function getRegistrySource(): PackageRegistrySource {
  if (registryCache) return registryCache.source;
  return getRemoteRegistryUrl() && remoteRegistryError === null ? 'remote' : 'bundled';
}

export function getRegistryStatus(): PackageRegistryStatus {
  return {
    source: getRegistrySource(),
    url: getRemoteRegistryUrl(),
    lastError: remoteRegistryError,
  };
}

export async function fetchRegistry(force = false): Promise<PackageRegistryEntry[]> {
  const remoteUrl = getRemoteRegistryUrl();
  const now = Date.now();
  if (!force && registryCache) {
    const ttl = registryCache.source === 'remote' ? REGISTRY_CACHE_TTL_MS : BUNDLED_CACHE_TTL_MS;
    if (now - registryCache.fetchedAt < ttl) return registryCache.entries;
  }
  if (!remoteUrl) {
    remoteRegistryError = null;
    const entries = getBuiltinRegistry();
    registryCache = { entries, source: 'bundled', fetchedAt: now };
    return entries;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REMOTE_REGISTRY_TIMEOUT_MS);
  try {
    const response = await fetch(remoteUrl, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} ${response.statusText}`.trim());
    }
    const entries = parseRemoteRegistryPayload(await response.json());
    remoteRegistryError = null;
    registryCache = { entries, source: 'remote', fetchedAt: Date.now() };
    return entries;
  } catch (error) {
    const message =
      error instanceof Error
        ? error.name === 'AbortError'
          ? `timeout after ${REMOTE_REGISTRY_TIMEOUT_MS}ms`
          : error.message
        : String(error);
    remoteRegistryError = message;
    console.warn(`WryxPKG: remote registry unavailable (${message}); using the bundled catalog`);
    const entries = getBuiltinRegistry();
    registryCache = { entries, source: 'bundled', fetchedAt: Date.now() };
    return entries;
  } finally {
    clearTimeout(timeout);
  }
}

function checkDependencies(manifest: PackageManifest, installed: Map<string, PackageInfo>): { satisfied: boolean; missing: string[] } {
  const missing: string[] = [];
  for (const dep of manifest.dependencies) {
    const [name, versionRange] = dep.split('@');
    const installedPkg = installed.get(name);
    if (!installedPkg) {
      missing.push(dep);
      continue;
    }
    // Simple version check (in reality, use semver)
    if (versionRange && !satisfies(installedPkg.manifest.version, versionRange)) {
      missing.push(`${dep} (have ${installedPkg.manifest.version})`);
    }
  }
  return { satisfied: missing.length === 0, missing };
}

function satisfies(version: string, range: string): boolean {
  // Simplified semver check
  if (range.startsWith('^')) {
    const [major] = version.split('.').map(Number);
    const [rangeMajor] = range.slice(1).split('.').map(Number);
    return major === rangeMajor;
  }
  if (range.startsWith('~')) {
    const [major, minor] = version.split('.').map(Number);
    const [rangeMajor, rangeMinor] = range.slice(1).split('.').map(Number);
    return major === rangeMajor && minor === rangeMinor;
  }
  return version === range;
}

function checkConflicts(manifest: PackageManifest, installed: Map<string, PackageInfo>): string[] {
  const conflicts: string[] = [];
  for (const conflict of manifest.conflicts ?? []) {
    if (installed.has(conflict)) {
      conflicts.push(conflict);
    }
  }
  return conflicts;
}

/** Numeric-aware comparison for package versions (e.g. 1.10.0 > 1.2.0). */
export function comparePackageVersions(a: string, b: string): number {
  const split = (value: string): Array<number | string> =>
    value.split(/[.+-]/).map((part) => (/^\d+$/.test(part) ? Number(part) : part));
  const left = split(a);
  const right = split(b);
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    const l = left[index];
    const r = right[index];
    if (l === undefined) return -1;
    if (r === undefined) return 1;
    if (typeof l === 'number' && typeof r === 'number') {
      if (l !== r) return l - r;
    } else if (String(l) !== String(r)) {
      return String(l).localeCompare(String(r));
    }
  }
  return 0;
}

function getLatestRegistryEntry(
  registry: PackageRegistryEntry[],
  name: string,
): PackageRegistryEntry | undefined {
  return registry
    .filter((entry) => entry.name === name)
    .sort((a, b) => comparePackageVersions(b.version, a.version))[0];
}

async function cleanupInstalledFiles(installPath: string, files: string[]): Promise<void> {
  for (const file of files) {
    try {
      await fs.deleteFile(file);
    } catch {
      // A missing file must not block cleanup of the rest.
    }
  }
  try {
    await fs.deleteFile(installPath, true);
  } catch {
    // Directory may already be gone.
  }
}

export class PackageManager {
  private listeners: Set<(event: PackageEvent) => void> = new Set();

  async initialize(): Promise<void> {
    const installed = loadInstalledPackages();
    await appManager.initialize();
    // Persisted packages must be registered with the application manager again
    // after a reload so the launcher and runtime can launch them.
    for (const pkg of installed.values()) {
      const manifest = pkg.manifest;
      if (!isValidPackageId(manifest?.id)) continue;
      if (!appManager.isInstalled(manifest.id)) {
        await appManager.hydrate(manifest, {
          enabled: pkg.enabled !== false,
          installedAt: pkg.installedAt,
          updatedAt: pkg.updatedAt,
        });
      } else {
        const existing = appManager.getInstallation(manifest.id);
        if (existing && existing.manifest.version !== manifest.version) {
          await appManager.update(manifest.id, manifest);
        }
        if (pkg.enabled !== false && !appManager.isEnabled(manifest.id)) {
          await appManager.enable(manifest.id);
        } else if (pkg.enabled === false && appManager.isEnabled(manifest.id)) {
          await appManager.disable(manifest.id);
        }
      }
    }
  }

  subscribe(listener: (event: PackageEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(event: PackageEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // Ignore
      }
    }
  }

  async search(query: string, page = 1, pageSize = 20): Promise<PackageSearchResult> {
    const registry = await fetchRegistry();
    const filtered = registry.filter(
      (pkg) =>
        pkg.name.toLowerCase().includes(query.toLowerCase()) ||
        pkg.description.toLowerCase().includes(query.toLowerCase())
    );

    const start = (page - 1) * pageSize;
    return {
      packages: filtered.slice(start, start + pageSize),
      total: filtered.length,
      page,
      pageSize,
    };
  }

  async getRegistryEntry(name: string, version?: string): Promise<PackageRegistryEntry | null> {
    const registry = await fetchRegistry();
    return registry.find((pkg) => pkg.name === name && (!version || pkg.version === version)) ?? null;
  }

  async install(name: string, version?: string, options: InstallOptions = {}): Promise<InstallResult> {
    const resultVersion = version ?? 'latest';
    const fail = (error: string, extra: Partial<InstallResult> = {}): InstallResult => {
      options.onStage?.('Failed', error);
      return {
        success: false,
        packageId: name,
        version: resultVersion,
        installedDependencies: [],
        warnings: [],
        error,
        ...extra,
      };
    };
    const cancelled = (): InstallResult => {
      options.onStage?.('Cancelled', 'Installation cancelled');
      return {
        success: false,
        packageId: name,
        version: resultVersion,
        installedDependencies: [],
        warnings: [],
        error: 'Installation cancelled',
      };
    };
    const isCancelled = (): boolean => options.signal?.aborted === true;

    if (!isValidPackageId(name)) return fail('Invalid package name');
    if (version !== undefined && (typeof version !== 'string' || !PACKAGE_VERSION_PATTERN.test(version))) {
      return fail('Invalid package version');
    }

    options.onStage?.('Preparing', `Validating ${name}`);
    const installed = loadInstalledPackages();

    // Check if already installed
    if (installed.has(name) && !options.force) {
      const existing = installed.get(name)!;
      if (!version || existing.manifest.version === version) {
        return fail('Package already installed (use force to reinstall)', {
          version: existing.manifest.version,
          warnings: [`Package ${name} already installed`],
        });
      }
    }
    if (isCancelled()) return cancelled();

    // Resolve catalog entry (remote when configured, bundled fallback). Only
    // announce Downloading when a remote registry is configured; bundled
    // package content is already local and is never described as downloaded.
    options.onStage?.('Preparing', `Resolving ${name}@${resultVersion} in the active catalog`);
    if (getRemoteRegistryUrl()) {
      options.onStage?.('Downloading', `Fetching ${name}@${resultVersion} from the configured remote registry`);
    }
    let entry: PackageRegistryEntry | null = null;
    try {
      entry = await this.getRegistryEntry(name, version);
    } catch (error) {
      return fail(`Could not read the package catalog: ${error instanceof Error ? error.message : String(error)}`);
    }
    if (isCancelled()) return cancelled();
    if (!entry) {
      return fail(`Package ${name}@${resultVersion} was not found in the active WryxPKG catalog`);
    }
    if (entry.signature) {
      return fail('Package is signed but no trusted public key is configured; refusing to install', {
        version: entry.version,
      });
    }

    // Strict manifest validation. The registry metadata is untrusted input.
    const built = buildManifestFromEntry(entry);
    if (!built.manifest) {
      return fail(built.error ?? 'Package manifest is invalid', { version: entry.version });
    }
    const manifest = built.manifest;

    // Check dependencies and conflicts before writing anything.
    if (!options.skipDependencies) {
      const depCheck = checkDependencies(manifest, installed);
      if (!depCheck.satisfied) {
        return fail(`Missing dependencies: ${depCheck.missing.join(', ')}`, { version: entry.version });
      }
    }
    const conflicts = checkConflicts(manifest, installed);
    if (conflicts.length > 0) {
      return fail(`Conflicts with installed packages: ${conflicts.join(', ')}`, { version: entry.version });
    }

    // Hash the packaged content before touching WryxFS.
    const bundle = bundleContent(entry.files);
    let expectedChecksum: string;
    try {
      expectedChecksum = await sha256Hex(bundle);
    } catch (error) {
      return fail(error instanceof Error ? error.message : String(error), { version: entry.version });
    }
    if (entry.checksum && entry.checksum !== expectedChecksum) {
      return fail('Checksum verification failed', { version: entry.version });
    }

    if (options.dryRun) {
      options.onStage?.('Completed', `Dry run complete for ${name}@${entry.version}`);
      return {
        success: true,
        packageId: name,
        version: entry.version,
        installedDependencies: entry.dependencies,
        warnings: ['Dry run - no changes made'],
      };
    }
    if (isCancelled()) return cancelled();

    // Install to a versioned WryxFS directory. The manifest entry point is
    // rewritten to the installed absolute path used by the React runtime.
    // The apps directory lives under /home/wryx/projects/wryxhub/terminal/apps
    const installPath = `/home/wryx/projects/wryxhub/terminal/apps/${name}@${entry.version}`;
    const bundleEntryPoint = manifest.entryPoint;
    const installedManifest: PackageManifest = {
      ...manifest,
      checksum: expectedChecksum,
      entryPoint: `${installPath}/${bundleEntryPoint}`,
    };
    const previous = installed.get(name);
    const files: string[] = [];

    try {
      options.onStage?.('Installing', `Writing ${entry.files.length} file(s) to ${installPath}`);
      await fs.createDirectory(installPath);
      for (const file of entry.files) {
        if (isCancelled()) throw new CancelledInstallError();
        const target = `${installPath}/${file.path}`;
        await fs.writeFile(target, file.content);
        files.push(target);
      }
      if (isCancelled()) throw new CancelledInstallError();

      options.onStage?.('Configuring', 'Verifying installed bytes and registering the application');
      const readBack: PackageFile[] = [];
      for (const file of entry.files) {
        if (isCancelled()) throw new CancelledInstallError();
        const target = `${installPath}/${file.path}`;
        const stored = await fs.readFile(target);
        readBack.push({ path: file.path, content: stored.content });
      }
      const installedChecksum = await sha256Hex(bundleContent(readBack));
      if (installedChecksum !== expectedChecksum) {
        throw new Error('Installed files did not re-hash to the expected checksum');
      }

      if (appManager.isInstalled(installedManifest.id)) {
        await appManager.update(installedManifest.id, installedManifest);
        if (!appManager.isEnabled(installedManifest.id)) await appManager.enable(installedManifest.id);
      } else {
        await appManager.install(installedManifest);
      }

      const now = Date.now();
      const packageInfo: PackageInfo = {
        manifest: installedManifest,
        installedAt: previous?.installedAt ?? now,
        updatedAt: now,
        enabled: true,
        installPath,
        files,
        verified: true,
        checksum: expectedChecksum,
        signatureStatus: 'unsigned',
      };
      installed.set(name, packageInfo);
      saveInstalledPackages(installed);

      // Remove the previous version's directory after the new version is live.
      if (previous && previous.installPath !== installPath) {
        await cleanupInstalledFiles(previous.installPath, previous.files);
      }

      options.onStage?.('Completed', `Installed ${name}@${entry.version}`);
      this.emit({
        type: previous ? 'updated' : 'installed',
        packageId: name,
        timestamp: now,
        version: entry.version,
      });

      return {
        success: true,
        packageId: name,
        version: entry.version,
        installedDependencies: entry.dependencies,
        warnings: [],
      };
    } catch (error) {
      // Never leave a half-written package or registration behind.
      await cleanupInstalledFiles(installPath, files);
      if (error instanceof CancelledInstallError || isCancelled()) return cancelled();
      return fail(`Installation failed: ${error instanceof Error ? error.message : String(error)}`, {
        version: entry.version,
      });
    }
  }

  async uninstall(name: string): Promise<void> {
    if (!isValidPackageId(name)) throw new Error('Invalid package name');
    const installed = loadInstalledPackages();
    const pkg = installed.get(name);

    if (!pkg) {
      throw new Error(`Package ${name} not installed`);
    }

    // Stop/unregister the application before removing its files.
    if (appManager.isInstalled(name)) {
      await appManager.uninstall(name);
    }
    await cleanupInstalledFiles(pkg.installPath, pkg.files);

    installed.delete(name);
    saveInstalledPackages(installed);

    this.emit({
      type: 'uninstalled',
      packageId: name,
      timestamp: Date.now(),
    });
  }

  async update(name: string, options: InstallOptions = {}): Promise<InstallResult> {
    if (!isValidPackageId(name)) {
      return {
        success: false,
        packageId: name,
        version: 'latest',
        installedDependencies: [],
        warnings: [],
        error: 'Invalid package name',
      };
    }
    const installed = loadInstalledPackages();
    const pkg = installed.get(name);

    if (!pkg) {
      throw new Error(`Package ${name} not installed`);
    }

    const registry = await fetchRegistry();
    const latest = getLatestRegistryEntry(registry, name);
    if (!latest || comparePackageVersions(latest.version, pkg.manifest.version) <= 0) {
      return {
        success: true,
        packageId: name,
        version: pkg.manifest.version,
        installedDependencies: [],
        warnings: ['Already at latest available version'],
      };
    }

    return this.install(name, latest.version, { ...options, force: true });
  }

  /** Installed packages with a newer catalog version available (WryxOS only). */
  async getAvailableUpdates(): Promise<PackageUpdateInfo[]> {
    const registry = await fetchRegistry();
    const updates: PackageUpdateInfo[] = [];
    for (const pkg of loadInstalledPackages().values()) {
      const latest = getLatestRegistryEntry(registry, pkg.manifest.id);
      if (latest && comparePackageVersions(latest.version, pkg.manifest.version) > 0) {
        updates.push({
          packageId: pkg.manifest.id,
          name: pkg.manifest.name,
          installedVersion: pkg.manifest.version,
          latestVersion: latest.version,
          entry: latest,
        });
      }
    }
    return updates;
  }

  /** Sum of installed WryxOS package bytes and file counts. */
  getStorageUsage(): WryxPkgStorageSummary {
    let bytes = 0;
    let files = 0;
    const all = loadInstalledPackages();
    for (const pkg of all.values()) {
      bytes += pkg.manifest.storageQuota ?? 0;
      files += pkg.files.length;
    }
    return { packages: all.size, files, bytes };
  }

  /** Recompute the checksum from WryxFS to detect corrupted or missing files. */
  async verifyPackage(name: string): Promise<{ verified: boolean; error?: string }> {
    if (!isValidPackageId(name)) return { verified: false, error: 'Invalid package name' };
    const installed = loadInstalledPackages();
    const pkg = installed.get(name);
    if (!pkg) return { verified: false, error: `Package ${name} not installed` };
    try {
      const files: PackageFile[] = [];
      for (const filePath of pkg.files) {
        const relative = filePath.startsWith(`${pkg.installPath}/`)
          ? filePath.slice(pkg.installPath.length + 1)
          : filePath;
        const stored = await fs.readFile(filePath);
        files.push({ path: relative, content: stored.content });
      }
      const checksum = await sha256Hex(bundleContent(files));
      const verified = checksum === pkg.checksum;
      if (pkg.verified !== verified) {
        pkg.verified = verified;
        saveInstalledPackages(installed);
      }
      return verified
        ? { verified: true }
        : { verified: false, error: 'Installed files no longer match the recorded SHA-256 checksum' };
    } catch (error) {
      pkg.verified = false;
      saveInstalledPackages(installed);
      return { verified: false, error: error instanceof Error ? error.message : String(error) };
    }
  }

  async rollback(name: string, targetVersion: string): Promise<void> {
    const installed = loadInstalledPackages();
    const pkg = installed.get(name);

    if (!pkg) {
      throw new Error(`Package ${name} not installed`);
    }

    // Uninstall current
    await this.uninstall(name);

    // Install target version
    const result = await this.install(name, targetVersion, { force: true });
    if (!result.success) {
      throw new Error(`Rollback failed: ${result.error}`);
    }
  }

  async enable(name: string): Promise<void> {
    const installed = loadInstalledPackages();
    const pkg = installed.get(name);

    if (!pkg) throw new Error(`Package ${name} not installed`);

    pkg.enabled = true;
    pkg.updatedAt = Date.now();
    saveInstalledPackages(installed);
    if (appManager.isInstalled(name)) await appManager.enable(name);

    this.emit({ type: 'enabled', packageId: name, timestamp: Date.now() });
  }

  async disable(name: string): Promise<void> {
    const installed = loadInstalledPackages();
    const pkg = installed.get(name);

    if (!pkg) throw new Error(`Package ${name} not installed`);

    pkg.enabled = false;
    pkg.updatedAt = Date.now();
    saveInstalledPackages(installed);
    if (appManager.isInstalled(name)) await appManager.disable(name);

    this.emit({ type: 'disabled', packageId: name, timestamp: Date.now() });
  }

  getInstalled(name: string): PackageInfo | undefined {
    return loadInstalledPackages().get(name);
  }

  getAllInstalled(): PackageInfo[] {
    return Array.from(loadInstalledPackages().values());
  }

  isInstalled(name: string): boolean {
    return loadInstalledPackages().has(name);
  }

  getManifest(name: string): PackageManifest | undefined {
    return loadInstalledPackages().get(name)?.manifest;
  }
}

export interface PackageEvent {
  type: 'installed' | 'uninstalled' | 'updated' | 'enabled' | 'disabled';
  packageId: string;
  timestamp: number;
  version?: string;
}

export const packageManager = new PackageManager();
