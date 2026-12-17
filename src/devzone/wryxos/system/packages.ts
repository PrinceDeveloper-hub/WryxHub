//! WryxOS Package Manager (WryxPKG)
//!
//! WryxOS packages are plain WryxFS directories with a manifest plus content
//! files. There is no remote registry configured in this build: the catalog is
//! bundled with the app, every install is hashed with SHA-256, and unsigned
//! packages are reported as unsigned instead of being presented as verified.

import { appManager, AppManifest } from './applications';
import * as fs from './fs';
import { readStoredJson, writeStoredJson } from './store';

export interface PackageManifest extends AppManifest {
  dependencies: string[]; // package IDs
  peerDependencies?: string[];
  repository?: string;
  license?: string;
  keywords?: string[];
  author?: string;
  homepage?: string;
  checksum?: string; // SHA-256 hex of the packaged content
  signature?: string; // reserved; no signing key is configured in this build
  minSystemVersion?: string;
  provides?: string[]; // virtual packages this provides
  conflicts?: string[]; // packages this conflicts with
}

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

export interface PackageRegistryEntry {
  name: string;
  version: string;
  description: string;
  /** Bundled catalog entries ship their content with the app. */
  source: 'bundled';
  files: PackageFile[];
  dependencies: string[];
  publishedAt: number;
  size: number;
  /** Optional expected SHA-256. Bundled entries are hashed at install time. */
  checksum?: string;
  signature?: string;
}

export interface InstallOptions {
  force?: boolean;
  skipDependencies?: boolean;
  dryRun?: boolean;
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

const INSTALLED_DB = 'wryxos-packages-installed-v1';
const REGISTRY_SOURCE = 'bundled' as const;

let installedCache: Map<string, PackageInfo> | null = null;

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

function getBuiltinRegistry(): PackageRegistryEntry[] {
  const coreFiles: PackageFile[] = [
    {
      path: 'manifest.json',
      content: JSON.stringify(
        {
          id: 'wryxos-core',
          name: 'WryxOS Core',
          version: '1.0.0',
          description: 'Metadata bundle for the WryxOS core system libraries',
          type: 'wasm',
          entryPoint: 'wryxos-core.wasm',
          permissions: [],
        },
        null,
        2,
      ),
    },
    {
      path: 'README.md',
      content:
        '# WryxOS Core\n\nBundled metadata package. The authoritative core is the KERNEXT WASM module served from /kernext_core.wasm.\n',
    },
  ];

  const shellFiles: PackageFile[] = [
    {
      path: 'manifest.json',
      content: JSON.stringify(
        {
          id: 'kernext-shell',
          name: 'KERNEXT Shell',
          version: '0.1.0',
          description: 'Shell metadata for Wryxterm (KERNEXT runs from the bundled WASM core)',
          type: 'wasm',
          entryPoint: 'kernext-shell.wasm',
          permissions: ['fs.read', 'process.exec'],
        },
        null,
        2,
      ),
    },
    {
      path: 'README.md',
      content:
        '# KERNEXT Shell\n\nBundled metadata package. Wryxterm executes the KERNEXT WASM core; this package records the shell version for WryxPKG.\n',
    },
  ];

  const convexFiles: PackageFile[] = [
    {
      path: 'manifest.json',
      content: JSON.stringify(
        {
          id: 'convex-tools',
          name: 'Convex Tools',
          version: '1.17.4',
          description: 'Convex helper metadata for WryxCode workspaces',
          type: 'react',
          entryPoint: 'convex-tools',
          permissions: ['fs.read', 'network.fetch'],
        },
        null,
        2,
      ),
    },
    {
      path: 'README.md',
      content:
        '# Convex Tools\n\nBundled metadata package. It does not install the Convex CLI; use the host terminal for `npx convex`.\n',
    },
  ];

  const entries: Array<Omit<PackageRegistryEntry, 'size' | 'source' | 'publishedAt'>> = [
    {
      name: 'wryxos-core',
      version: '1.0.0',
      description: 'WryxOS core system metadata',
      files: coreFiles,
      dependencies: [],
    },
    {
      name: 'kernext-shell',
      version: '0.1.0',
      description: 'KERNEXT shell metadata for Wryxterm',
      files: shellFiles,
      dependencies: [],
    },
    {
      name: 'convex-tools',
      version: '1.17.4',
      description: 'Convex helper metadata for WryxCode',
      files: convexFiles,
      dependencies: ['wryxos-core'],
    },
  ];

  return entries.map((entry) => ({
    ...entry,
    source: REGISTRY_SOURCE,
    publishedAt: Date.parse('2026-01-01T00:00:00Z'),
    size: new TextEncoder().encode(bundleContent(entry.files)).length,
  }));
}

export function getRegistrySource(): 'bundled' {
  return REGISTRY_SOURCE;
}

export async function fetchRegistry(): Promise<PackageRegistryEntry[]> {
  return getBuiltinRegistry();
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

export class PackageManager {
  private listeners: Set<(event: PackageEvent) => void> = new Set();

  async initialize(): Promise<void> {
    loadInstalledPackages();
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
    const installed = loadInstalledPackages();

    // Check if already installed
    if (installed.has(name) && !options.force) {
      const existing = installed.get(name)!;
      if (!version || existing.manifest.version === version) {
        return {
          success: false,
          packageId: name,
          version: existing.manifest.version,
          installedDependencies: [],
          warnings: [`Package ${name} already installed`],
          error: 'Package already installed (use force to reinstall)',
        };
      }
    }

    // Fetch bundled catalog entry
    const entry = await this.getRegistryEntry(name, version);
    if (!entry) {
      return {
        success: false,
        packageId: name,
        version: version ?? 'latest',
        installedDependencies: [],
        warnings: [],
        error: `Package ${name}@${version ?? 'latest'} is not in the bundled WryxPKG catalog`,
      };
    }

    if (entry.signature) {
      return {
        success: false,
        packageId: name,
        version: entry.version,
        installedDependencies: [],
        warnings: [],
        error: 'Package is signed but no trusted public key is configured; refusing to install',
      };
    }

    // Create manifest from catalog entry
    const manifest: PackageManifest = {
      id: entry.name,
      name: entry.name,
      version: entry.version,
      description: entry.description,
      icon: 'package',
      entryPoint: 'manifest.json',
      type: 'wasm',
      permissions: ['fs.read'],
      dependencies: entry.dependencies,
      storageQuota: entry.size,
      repository: 'bundled://wryxos-pkg',
      checksum: entry.checksum,
    };

    // Check dependencies
    if (!options.skipDependencies) {
      const depCheck = checkDependencies(manifest, installed);
      if (!depCheck.satisfied) {
        return {
          success: false,
          packageId: name,
          version: entry.version,
          installedDependencies: [],
          warnings: [],
          error: `Missing dependencies: ${depCheck.missing.join(', ')}`,
        };
      }
    }

    // Check conflicts
    const conflicts = checkConflicts(manifest, installed);
    if (conflicts.length > 0) {
      return {
        success: false,
        packageId: name,
        version: entry.version,
        installedDependencies: [],
        warnings: [],
        error: `Conflicts with installed packages: ${conflicts.join(', ')}`,
      };
    }

    if (options.dryRun) {
      return {
        success: true,
        packageId: name,
        version: entry.version,
        installedDependencies: entry.dependencies,
        warnings: ['Dry run - no changes made'],
      };
    }

    // Install package: hash the bundled content, write real files, re-hash.
    const installPath = `/apps/${name}@${entry.version}`;
    const bundle = bundleContent(entry.files);
    const expectedChecksum = await sha256Hex(bundle);
    if (entry.checksum && entry.checksum !== expectedChecksum) {
      return {
        success: false,
        packageId: name,
        version: entry.version,
        installedDependencies: [],
        warnings: [],
        error: 'Checksum verification failed',
      };
    }

    await fs.createDirectory(installPath);
    const files: string[] = [];
    for (const file of entry.files) {
      const target = `${installPath}/${file.path}`;
      await fs.writeFile(target, file.content);
      files.push(target);
    }

    // Read back every file and verify the installed bytes.
    const readBack: PackageFile[] = [];
    for (const file of entry.files) {
      const target = `${installPath}/${file.path}`;
      const stored = await fs.readFile(target);
      readBack.push({ path: file.path, content: stored.content });
    }
    const installedChecksum = await sha256Hex(bundleContent(readBack));
    const verified = installedChecksum === expectedChecksum;

    const packageInfo: PackageInfo = {
      manifest: { ...manifest, checksum: expectedChecksum },
      installedAt: Date.now(),
      updatedAt: Date.now(),
      enabled: true,
      installPath,
      files,
      verified,
      checksum: expectedChecksum,
      signatureStatus: 'unsigned',
    };

    installed.set(name, packageInfo);
    saveInstalledPackages(installed);

    // Register as application when it does not collide with a built-in app.
    if (!appManager.isInstalled(manifest.id)) {
      await appManager.install(manifest);
    }

    this.emit({
      type: 'installed',
      packageId: name,
      timestamp: Date.now(),
      version: entry.version,
    });

    return {
      success: true,
      packageId: name,
      version: entry.version,
      installedDependencies: entry.dependencies,
      warnings: verified ? [] : ['Installed files did not re-hash to the expected checksum'],
    };
  }

  async uninstall(name: string): Promise<void> {
    const installed = loadInstalledPackages();
    const pkg = installed.get(name);

    if (!pkg) {
      throw new Error(`Package ${name} not installed`);
    }

    // Remove files, then the package directory when empty.
    for (const file of pkg.files) {
      try {
        await fs.deleteFile(file);
      } catch {
        // A missing file must not block uninstalling the rest.
      }
    }
    try {
      await fs.deleteFile(pkg.installPath, true);
    } catch {
      // Directory may already be gone.
    }

    if (appManager.isInstalled(name)) {
      await appManager.uninstall(name);
    }

    installed.delete(name);
    saveInstalledPackages(installed);

    this.emit({
      type: 'uninstalled',
      packageId: name,
      timestamp: Date.now(),
    });
  }

  async update(name: string): Promise<InstallResult> {
    const installed = loadInstalledPackages();
    const pkg = installed.get(name);

    if (!pkg) {
      throw new Error(`Package ${name} not installed`);
    }

    // Check for newer version in the bundled catalog
    const registry = await fetchRegistry();
    const latest = registry
      .filter((p) => p.name === name)
      .sort((a, b) => b.publishedAt - a.publishedAt)[0];

    if (!latest || latest.version === pkg.manifest.version) {
      return {
        success: true,
        packageId: name,
        version: pkg.manifest.version,
        installedDependencies: [],
        warnings: ['Already at latest bundled version'],
      };
    }

    return this.install(name, latest.version, { force: true });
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
    await appManager.enable(name);

    this.emit({ type: 'enabled', packageId: name, timestamp: Date.now() });
  }

  async disable(name: string): Promise<void> {
    const installed = loadInstalledPackages();
    const pkg = installed.get(name);

    if (!pkg) throw new Error(`Package ${name} not installed`);

    pkg.enabled = false;
    pkg.updatedAt = Date.now();
    saveInstalledPackages(installed);
    await appManager.disable(name);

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
