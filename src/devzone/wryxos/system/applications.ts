//! WryxOS Application Manager
//!
//! Handles application manifests, installation, launch, lifecycle,
//! and permissions for browser-native applications.

import { readStoredJson, writeStoredJson } from './store';

const PERMISSION_OVERRIDES_KEY = 'wryxos-app-permission-overrides-v1';

export type AppType = 'react' | 'html' | 'wasm' | 'worker';

export interface AppManifest {
  id: string;
  name: string;
  version: string;
  description: string;
  icon: string;
  entryPoint: string;
  type: AppType;
  permissions: string[];
  storageQuota?: number;
  memoryLimit?: number;
  cpuLimit?: number;
  autoStart?: boolean;
  hidden?: boolean;
}

export interface AppInstallation {
  manifest: AppManifest;
  installedAt: number;
  updatedAt: number;
  enabled: boolean;
  installPath?: string;
}

export interface AppInstance {
  installation: AppInstallation;
  pid: number;
  state: 'starting' | 'running' | 'suspended' | 'stopped' | 'crashed' | 'completed';
  startedAt: number;
  worker?: Worker;
  abortController?: AbortController;
}

export interface AppPermission {
  name: string;
  description: string;
  granted: boolean;
}

type AppListener = (event: AppEvent) => void;

export interface AppEvent {
  type: 'installed' | 'uninstalled' | 'updated' | 'enabled' | 'disabled' | 'launched' | 'terminated' | 'crashed';
  appId: string;
  timestamp: number;
  details?: Record<string, unknown>;
}

const BUILTIN_APPS: AppManifest[] = [
  {
    id: 'terminal',
    name: 'Wryxterm',
    version: '0.1.0',
    description: 'KERNEXT-powered terminal emulator',
    icon: 'terminal',
    entryPoint: 'wryxterm',
    type: 'react',
    permissions: ['fs.read', 'fs.write', 'process.exec', 'system.info', 'ipc.send', 'ipc.receive'],
  },
  {
    id: 'editor',
    name: 'WryxCode',
    version: '0.1.0',
    description: 'Code editor with integrated terminal',
    icon: 'code',
    entryPoint: 'wryxcode',
    type: 'react',
    permissions: ['fs.read', 'fs.write', 'fs.create', 'fs.delete'],
  },
  {
    id: 'files',
    name: 'File Manager',
    version: '0.1.0',
    description: 'Browse and manage the virtual filesystem',
    icon: 'folder',
    entryPoint: 'filemanager',
    type: 'react',
    permissions: ['fs.read', 'fs.write', 'fs.create', 'fs.delete', 'fs.move'],
  },
  {
    id: 'monitor',
    name: 'System Monitor',
    version: '0.1.0',
    description: 'System resource and process monitoring',
    icon: 'monitoring',
    entryPoint: 'monitor',
    type: 'react',
    permissions: ['system.info', 'process.list', 'process.kill'],
  },
  {
    id: 'browser',
    name: 'Browser',
    version: '0.1.0',
    description: 'Internal web browser',
    icon: 'public',
    entryPoint: 'browser',
    type: 'react',
    permissions: ['network.fetch', 'network.websocket'],
  },
  {
    id: 'settings',
    name: 'Settings',
    version: '0.1.0',
    description: 'WryxOS system settings',
    icon: 'tune',
    entryPoint: 'settings',
    type: 'react',
    permissions: ['system.config', 'storage.manage', 'ipc.send', 'ipc.receive'],
  },
];

export class ApplicationManager {
  private installations: Map<string, AppInstallation> = new Map();
  private instances: Map<string, AppInstance> = new Map();
  private listeners: Set<AppListener> = new Set();
  private initialized = false;
  private permissionOverrides: Map<string, Set<string>> | null = null;

  private loadPermissionOverrides(): Map<string, Set<string>> {
    if (this.permissionOverrides) return this.permissionOverrides;
    const stored = readStoredJson<Record<string, string[]>>(PERMISSION_OVERRIDES_KEY, {});
    const map = new Map<string, Set<string>>();
    for (const [appId, permissions] of Object.entries(stored)) {
      if (!Array.isArray(permissions)) continue;
      map.set(appId, new Set(permissions.filter((permission): permission is string => typeof permission === 'string')));
    }
    this.permissionOverrides = map;
    return map;
  }

  private savePermissionOverrides(): void {
    const overrides = this.loadPermissionOverrides();
    writeStoredJson(
      PERMISSION_OVERRIDES_KEY,
      Object.fromEntries(Array.from(overrides.entries()).map(([id, set]) => [id, Array.from(set)])),
    );
  }

  async initialize(): Promise<void> {
    if (this.initialized) return;

    // Load built-in applications
    for (const manifest of BUILTIN_APPS) {
      this.installations.set(manifest.id, {
        manifest,
        installedAt: Date.now(),
        updatedAt: Date.now(),
        enabled: true,
      });
    }

    this.initialized = true;
  }

  async loadApplications(): Promise<void> {
    await this.initialize();
  }

  getManifest(appId: string): AppManifest | undefined {
    return this.installations.get(appId)?.manifest;
  }

  getAllManifests(): AppManifest[] {
    return Array.from(this.installations.values())
      .filter((i) => i.enabled && !i.manifest.hidden)
      .map((i) => i.manifest);
  }

  getInstallation(appId: string): AppInstallation | undefined {
    return this.installations.get(appId);
  }

  getInstance(appId: string): AppInstance | undefined {
    return this.instances.get(appId);
  }

  getAllInstances(): AppInstance[] {
    return Array.from(this.instances.values());
  }

  isInstalled(appId: string): boolean {
    return this.installations.has(appId);
  }

  isEnabled(appId: string): boolean {
    return this.installations.get(appId)?.enabled ?? false;
  }

  isRunning(appId: string): boolean {
    const instance = this.instances.get(appId);
    return instance?.state === 'running';
  }

  subscribe(listener: AppListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(event: AppEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // Ignore
      }
    }
  }

  /**
   * Restore a previously persisted installation (e.g. a WryxOS package loaded
   * from WryxFS metadata at startup) without treating it as a fresh install,
   * so the user's saved permission decisions are preserved.
   */
  async hydrate(
    manifest: AppManifest,
    options: { enabled?: boolean; installedAt?: number; updatedAt?: number } = {},
  ): Promise<void> {
    this.validateManifest(manifest);
    const now = Date.now();
    this.installations.set(manifest.id, {
      manifest,
      installedAt: options.installedAt ?? now,
      updatedAt: options.updatedAt ?? now,
      enabled: options.enabled !== false,
    });
  }

  async install(manifest: AppManifest): Promise<void> {
    if (this.installations.has(manifest.id)) {
      throw new Error(`Application ${manifest.id} already installed`);
    }

    // Validate manifest
    this.validateManifest(manifest);

    const installation: AppInstallation = {
      manifest,
      installedAt: Date.now(),
      updatedAt: Date.now(),
      enabled: true,
    };

    this.installations.set(manifest.id, installation);
    const overrides = this.loadPermissionOverrides();
    // A fresh install starts with every declared permission granted; an update
    // keeps explicit user decisions for permissions that still exist.
    overrides.delete(manifest.id);
    this.savePermissionOverrides();
    this.emit({ type: 'installed', appId: manifest.id, timestamp: Date.now() });
  }

  async uninstall(appId: string): Promise<void> {
    const installation = this.installations.get(appId);
    if (!installation) throw new Error(`Application ${appId} not installed`);

    // Stop if running
    if (this.isRunning(appId)) {
      await this.terminate(appId);
    }

    this.installations.delete(appId);
    const overrides = this.loadPermissionOverrides();
    if (overrides.delete(appId)) this.savePermissionOverrides();
    this.emit({ type: 'uninstalled', appId, timestamp: Date.now() });
  }

  async update(appId: string, manifest: Partial<AppManifest>): Promise<void> {
    const installation = this.installations.get(appId);
    if (!installation) throw new Error(`Application ${appId} not installed`);

    const updatedManifest = { ...installation.manifest, ...manifest };
    this.validateManifest(updatedManifest);

    installation.manifest = updatedManifest;
    installation.updatedAt = Date.now();
    this.emit({ type: 'updated', appId, timestamp: Date.now() });
  }

  async enable(appId: string): Promise<void> {
    const installation = this.installations.get(appId);
    if (!installation) throw new Error(`Application ${appId} not installed`);

    installation.enabled = true;
    this.emit({ type: 'enabled', appId, timestamp: Date.now() });
  }

  async disable(appId: string): Promise<void> {
    const installation = this.installations.get(appId);
    if (!installation) throw new Error(`Application ${appId} not installed`);

    if (this.isRunning(appId)) {
      await this.terminate(appId);
    }

    installation.enabled = false;
    this.emit({ type: 'disabled', appId, timestamp: Date.now() });
  }

  async launch(appId: string): Promise<AppInstance> {
    const installation = this.installations.get(appId);
    if (!installation) throw new Error(`Application ${appId} not installed`);
    if (!installation.enabled) throw new Error(`Application ${appId} is disabled`);
    if (this.isRunning(appId)) {
      return this.instances.get(appId)!;
    }

    // Create process
    const { processManager } = await import('./process');
    const process = await processManager.createProcess({
      name: installation.manifest.name,
      command: installation.manifest.entryPoint,
      type: 'application',
      memoryLimit: installation.manifest.memoryLimit,
    });

    await processManager.startProcess(process.pid);

    const instance: AppInstance = {
      installation,
      pid: process.pid,
      state: 'running',
      startedAt: Date.now(),
    };

    this.instances.set(appId, instance);
    this.emit({ type: 'launched', appId, timestamp: Date.now(), details: { state: 'running', pid: process.pid } });

    return instance;
  }

  async terminate(appId: string): Promise<void> {
    const instance = this.instances.get(appId);
    if (!instance) return;

    const { processManager } = await import('./process');
    await processManager.terminateProcess(instance.pid);

    instance.state = 'stopped';
    this.instances.delete(appId);
    this.emit({ type: 'terminated', appId, timestamp: Date.now() });
  }

  async suspend(appId: string): Promise<void> {
    const instance = this.instances.get(appId);
    if (!instance || instance.state !== 'running') return;

    const { processManager } = await import('./process');
    processManager.suspendProcess(instance.pid);

    instance.state = 'suspended';
    this.emit({ type: 'terminated', appId, timestamp: Date.now(), details: { state: 'suspended' } });
  }

  async resume(appId: string): Promise<void> {
    const instance = this.instances.get(appId);
    if (!instance || instance.state !== 'suspended') return;

    const { processManager } = await import('./process');
    processManager.resumeProcess(instance.pid);

    instance.state = 'running';
    this.emit({ type: 'launched', appId, timestamp: Date.now(), details: { state: 'running' } });
  }

  /** Permissions actually granted to the app after user overrides. */
  getGrantedPermissions(appId: string): string[] {
    const installation = this.installations.get(appId);
    if (!installation || !installation.enabled) return [];
    const overrides = this.loadPermissionOverrides().get(appId);
    if (!overrides) return [...installation.manifest.permissions];
    return installation.manifest.permissions.filter((permission) => overrides.has(permission));
  }

  /** Grant or revoke one declared permission for an installed application. */
  setPermissionGrant(appId: string, permission: string, granted: boolean): void {
    const installation = this.installations.get(appId);
    if (!installation) throw new Error(`Application ${appId} not installed`);
    if (!installation.manifest.permissions.includes(permission)) {
      throw new Error(`Application ${appId} does not declare permission ${permission}`);
    }
    const overrides = this.loadPermissionOverrides();
    const current = overrides.get(appId) ?? new Set(installation.manifest.permissions);
    if (granted) current.add(permission);
    else current.delete(permission);
    overrides.set(appId, current);
    this.savePermissionOverrides();
    this.emit({ type: 'updated', appId, timestamp: Date.now(), details: { permission, granted } });
  }

  /** Restore all declared permissions to granted for an installed app. */
  resetPermissions(appId: string): void {
    const installation = this.installations.get(appId);
    if (!installation) throw new Error(`Application ${appId} not installed`);
    const overrides = this.loadPermissionOverrides();
    if (overrides.delete(appId)) this.savePermissionOverrides();
    this.emit({ type: 'updated', appId, timestamp: Date.now(), details: { permissionsReset: true } });
  }

  getPermissions(appId: string): AppPermission[] {
    const installation = this.installations.get(appId);
    if (!installation) return [];
    const granted = new Set(this.getGrantedPermissions(appId));

    return installation.manifest.permissions.map((perm) => ({
      name: perm,
      description: this.getPermissionDescription(perm),
      granted: granted.has(perm),
    }));
  }

  private getPermissionDescription(permission: string): string {
    const descriptions: Record<string, string> = {
      'fs.read': 'Read files from the virtual filesystem',
      'fs.write': 'Write files to the virtual filesystem',
      'fs.create': 'Create new files and directories',
      'fs.delete': 'Delete files and directories',
      'fs.move': 'Move and rename files',
      'process.exec': 'Execute commands in the terminal',
      'process.list': 'List running processes',
      'process.kill': 'Terminate processes',
      'system.info': 'Read system information',
      'system.config': 'Modify system configuration',
      'storage.manage': 'Manage storage backends',
      'network.fetch': 'Make HTTP requests',
      'network.websocket': 'Open WebSocket connections',
    };
    return descriptions[permission] ?? permission;
  }

  private validateManifest(manifest: AppManifest): void {
    if (!manifest.id || !/^[a-z0-9-]+$/.test(manifest.id)) {
      throw new Error('Invalid app ID: must be lowercase alphanumeric with hyphens');
    }
    if (!manifest.name) throw new Error('App name is required');
    if (!manifest.version) throw new Error('App version is required');
    if (!manifest.entryPoint) throw new Error('Entry point is required');
    if (!['react', 'html', 'wasm', 'worker'].includes(manifest.type)) {
      throw new Error('Invalid app type');
    }
  }

  destroy(): void {
    this.listeners.clear();
    this.installations.clear();
    this.instances.clear();
    this.permissionOverrides = null;
    this.initialized = false;
  }
}

// Singleton instance
export const appManager = new ApplicationManager();
