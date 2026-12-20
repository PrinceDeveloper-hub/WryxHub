//! WryxOS Boot Manager
//!
//! Drives the real startup sequence. Every stage performs actual work — the
//! browser capability probe, KERNEXT core instantiation, WryxFS storage mount,
//! snapshot restore, service registration/startup, application registry load,
//! process table seeding and the lifecycle hand-off — and reports it through
//! the boot event stream the boot screen renders.
//!
//! The boot manager is deliberately honest about failure: a stage that cannot
//! run is reported as `boot_failed`, then a bounded recovery pass inspects the
//! configuration and filesystem and restarts services. It never claims a stage
//! succeeded when the underlying work did not run.

import {
  BOOT_MODE_INFO,
  appendBootLog,
  getBootLog,
  loadBootPreferences,
  resolveStartupMode,
  saveBootPreferences,
  type BootLogLevel,
  type BootMode,
} from './bootPreferences';
import type { ServiceConfig, ServiceManager } from './services';

export const BOOT_MANAGER_VERSION = '2.1.0';

export type BootStage =
  | 'power_on'
  | 'boot_initializing'
  | 'environment_check'
  | 'mode_selected'
  | 'core_initializing'
  | 'filesystem_initializing'
  | 'service_initializing'
  | 'application_initializing'
  | 'desktop_loading'
  | 'ready'
  | 'boot_failed'
  | 'recovery';

/** The ordered happy-path stages, used for progress reporting. */
export const BOOT_STAGE_SEQUENCE: BootStage[] = [
  'power_on',
  'boot_initializing',
  'environment_check',
  'mode_selected',
  'core_initializing',
  'filesystem_initializing',
  'service_initializing',
  'application_initializing',
  'desktop_loading',
  'ready',
];

export const BOOT_STAGE_LABELS: Record<BootStage, string> = {
  power_on: 'Power on',
  boot_initializing: 'Boot initializing',
  environment_check: 'Environment check',
  mode_selected: 'Mode selected',
  core_initializing: 'Core initializing',
  filesystem_initializing: 'Filesystem initializing',
  service_initializing: 'Service initializing',
  application_initializing: 'Application initializing',
  desktop_loading: 'Desktop loading',
  ready: 'Ready',
  boot_failed: 'Boot failed',
  recovery: 'Recovery',
};

export function bootStageProgress(stage: BootStage): number {
  const index = BOOT_STAGE_SEQUENCE.indexOf(stage);
  if (index < 0) return stage === 'boot_failed' ? 0 : 1;
  return (index + 1) / BOOT_STAGE_SEQUENCE.length;
}

export interface BootEvent {
  stage: BootStage;
  timestamp: number;
  message: string;
  level: BootLogLevel;
  mode: BootMode;
  detail?: string;
}

export type BootEventListener = (event: BootEvent) => void;

export interface BootEnvironmentReport {
  checkedAt: number;
  wasm: boolean;
  opfs: boolean;
  fileSystemAccess: boolean;
  indexedDb: boolean;
  secureContext: boolean;
  sharedArrayBuffer: boolean;
  /** Loopback probe / connection result for the WryxBridge companion. */
  companion: 'available' | 'unavailable' | 'not-probed' | 'connected';
  /** WSL distributions reported by WryxBridge (Linux Integration mode only). */
  wslDistros?: string[];
  wslAvailable?: boolean;
  storageBackend: string | null;
  storageAvailable: boolean | null;
  storageQuota: number | null;
  /** Version reported by the KERNEXT filesystem system API, once the core is up. */
  fsApiVersion: number | null;
  snapshotRestored: boolean;
  warnings: string[];
}

export interface BootResult {
  ok: boolean;
  stage: BootStage;
  mode: BootMode;
  error?: string;
  /** True when the recovery pass brought a failed boot back to a usable state. */
  recovered: boolean;
  environment: BootEnvironmentReport | null;
}

export interface BootManagerConfig {
  maxRetries: number;
  retryDelayMs: number;
  wasmTimeoutMs: number;
  storageTimeoutMs: number;
  serviceTimeoutMs: number;
}

const DEFAULT_CONFIG: BootManagerConfig = {
  maxRetries: 2,
  retryDelayMs: 400,
  wasmTimeoutMs: 8000,
  storageTimeoutMs: 5000,
  serviceTimeoutMs: 15000,
};

const MAX_BOOT_EVENTS = 160;
const COMPANION_PROBE_TIMEOUT_MS = 1500;
const COMPANION_PORT = 9443;

function companionSocketUrl(): string {
  // Browsers block ws:// from HTTPS pages; the companion must serve TLS when
  // WryxHub is hosted over HTTPS, so mirror the page protocol here.
  const secure = typeof window !== 'undefined' && window.location.protocol === 'https:';
  return `${secure ? 'wss' : 'ws'}://127.0.0.1:${COMPANION_PORT}`;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function probeCompanion(): Promise<'available' | 'unavailable'> {
  if (typeof WebSocket === 'undefined') return 'unavailable';

  return new Promise((resolve) => {
    let settled = false;
    let socket: WebSocket;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const finish = (result: 'available' | 'unavailable') => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      try {
        socket.close();
      } catch {
        // Socket may already be closed.
      }
      resolve(result);
    };

    try {
      socket = new WebSocket(companionSocketUrl());
    } catch {
      resolve('unavailable');
      return;
    }

    timer = setTimeout(() => finish('unavailable'), COMPANION_PROBE_TIMEOUT_MS);
    socket.onopen = () => finish('available');
    socket.onerror = () => finish('unavailable');
    socket.onclose = () => finish('unavailable');
  });
}

/**
 * Probe what this browser can actually provide. Nothing here is assumed: each
 * flag is read from the running environment and surfaced in the boot log.
 */
export async function detectBootEnvironment(mode: BootMode): Promise<BootEnvironmentReport> {
  const warnings: string[] = [];

  const hasWasm =
    typeof WebAssembly === 'object' && typeof WebAssembly.instantiate === 'function';
  if (!hasWasm) warnings.push('WebAssembly is unavailable — the KERNEXT core cannot load');

  const hasOpfs =
    typeof navigator !== 'undefined' && typeof navigator.storage?.getDirectory === 'function';
  if (!hasOpfs) {
    warnings.push('Origin Private File System is unavailable — storage falls back to IndexedDB');
  }

  const hasFileSystemAccess =
    typeof window !== 'undefined' && 'showDirectoryPicker' in window;
  if (!hasFileSystemAccess) {
    warnings.push(
      'File System Access API is unavailable — local Windows folders cannot be mounted in this browser',
    );
  }

  const hasIndexedDb = typeof indexedDB !== 'undefined';
  if (!hasIndexedDb) warnings.push('IndexedDB is unavailable — snapshots cannot persist');

  const secureContext = typeof window !== 'undefined' ? window.isSecureContext : false;
  if (typeof window !== 'undefined' && !secureContext) {
    warnings.push('Not a secure context — persistent storage and the companion require HTTPS or localhost');
  }

  const sharedArrayBuffer = typeof SharedArrayBuffer !== 'undefined';

  let companion: BootEnvironmentReport['companion'] = 'not-probed';
  if (mode === 'linux') {
    companion = await probeCompanion();
    if (companion === 'unavailable') {
      warnings.push(
        'WryxBridge companion is not reachable on 127.0.0.1:9443 — Linux integration starts in Native Mode',
      );
    }
  }

  return {
    checkedAt: Date.now(),
    wasm: hasWasm,
    opfs: hasOpfs,
    fileSystemAccess: hasFileSystemAccess,
    indexedDb: hasIndexedDb,
    secureContext,
    sharedArrayBuffer,
    companion,
    storageBackend: null,
    storageAvailable: null,
    storageQuota: null,
    fsApiVersion: null,
    snapshotRestored: false,
    warnings,
  };
}

export function exportBootDiagnostics(environment?: BootEnvironmentReport | null): string {
  return JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      bootManager: `WryxOS Boot Manager ${BOOT_MANAGER_VERSION}`,
      preferences: loadBootPreferences(),
      environment: environment ?? null,
      log: getBootLog(),
    },
    null,
    2,
  );
}

export class BootManager {
  private stage: BootStage = 'power_on';
  private mode: BootMode = 'normal';
  private environment: BootEnvironmentReport | null = null;
  private events: BootEvent[] = [];
  private listeners: Set<BootEventListener> = new Set();
  private inflight: Promise<BootResult> | null = null;
  private abortRequested = false;
  private hooksRegistered = false;
  private config: BootManagerConfig;

  constructor(config?: Partial<BootManagerConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  getStage(): BootStage {
    return this.stage;
  }

  getMode(): BootMode {
    return this.mode;
  }

  getEnvironment(): BootEnvironmentReport | null {
    return this.environment;
  }

  getEvents(): BootEvent[] {
    return [...this.events];
  }

  getPreferences() {
    return loadBootPreferences();
  }

  isBooting(): boolean {
    return this.inflight !== null;
  }

  subscribe(listener: BootEventListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Run the boot sequence. Concurrent callers share one run; the result is
   * never thrown so the boot screen can render a failure instead of crashing.
   */
  async boot(mode?: BootMode): Promise<BootResult> {
    if (this.inflight) return this.inflight;
    const task = this.runBoot(mode).finally(() => {
      this.inflight = null;
    });
    this.inflight = task;
    return task;
  }

  /** Ask the sequence to stop at the next stage boundary. */
  abort(): void {
    if (this.inflight) this.abortRequested = true;
  }

  reset(): void {
    if (this.inflight) return;
    this.stage = 'power_on';
    this.events = [];
  }

  private emit(
    stage: BootStage,
    message: string,
    level: BootLogLevel = 'info',
    detail?: string,
  ): void {
    this.stage = stage;
    const event: BootEvent = {
      stage,
      timestamp: Date.now(),
      message,
      level,
      mode: this.mode,
      detail,
    };
    this.events = [...this.events, event].slice(-MAX_BOOT_EVENTS);
    appendBootLog({
      timestamp: event.timestamp,
      level,
      stage,
      message,
      mode: this.mode,
      detail,
    });
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // A UI listener must never abort boot.
      }
    }
  }

  private checkAbort(): void {
    if (this.abortRequested) throw new Error('Boot aborted by user');
  }

  private async runBoot(mode?: BootMode): Promise<BootResult> {
    const preferences = loadBootPreferences();
    const target: BootMode = mode ?? resolveStartupMode(preferences);
    this.mode = target;
    this.events = [];
    this.abortRequested = false;
    let failingStage: BootStage = 'power_on';

    try {
      this.emit('power_on', `Power on · ${BOOT_MODE_INFO[target].label}`, 'info');
      this.checkAbort();

      // BOOT_INITIALIZING — validate the persisted configuration.
      failingStage = 'boot_initializing';
      const validated = loadBootPreferences();
      saveBootPreferences({ lastMode: target });
      this.emit(
        'boot_initializing',
        `Boot configuration validated · default ${BOOT_MODE_INFO[validated.defaultMode].shortLabel}, timeout ${
          validated.timeoutSeconds === 0 ? 'disabled' : `${validated.timeoutSeconds}s`
        }`,
        'ok',
      );
      this.checkAbort();

      // ENVIRONMENT_CHECK — real capability probe.
      failingStage = 'environment_check';
      this.emit(
        'environment_check',
        'Probing browser capabilities, storage backends and bridge availability…',
        'info',
      );
      const environment = await detectBootEnvironment(target);
      this.environment = environment;
      for (const warning of environment.warnings) {
        this.emit('environment_check', warning, 'warn');
      }
      this.emit(
        'environment_check',
        environment.warnings.length === 0
          ? 'Environment check complete · all required capabilities available'
          : `Environment check complete · ${environment.warnings.length} warning(s)`,
        environment.warnings.length === 0 ? 'ok' : 'warn',
      );
      this.checkAbort();

      // MODE_SELECTED
      failingStage = 'mode_selected';
      this.emit(
        'mode_selected',
        `${BOOT_MODE_INFO[target].label} · ${BOOT_MODE_INFO[target].description}`,
        'info',
      );
      this.checkAbort();

      // CORE_INITIALIZING
      failingStage = 'core_initializing';
      this.emit('core_initializing', 'Initializing the KERNEXT core…', 'info');
      try {
        await this.initCore(environment);
        this.emit(
          'core_initializing',
          environment.fsApiVersion === null
            ? 'KERNEXT core online'
            : `KERNEXT core online · filesystem API v${environment.fsApiVersion}`,
          'ok',
        );
      } catch (error) {
        if (target === 'safe' || target === 'recovery') {
          this.emit(
            'core_initializing',
            `KERNEXT core unavailable (${messageOf(error)}) — continuing with the JavaScript fallback`,
            'warn',
          );
        } else {
          throw error;
        }
      }
      this.checkAbort();

      // FILESYSTEM_INITIALIZING
      failingStage = 'filesystem_initializing';
      await this.initFilesystem(target, environment);
      this.checkAbort();

      // SERVICE_INITIALIZING
      failingStage = 'service_initializing';
      await this.initServices(target);
      if (target === 'linux') {
        await this.connectLinuxBridge(environment);
      }
      this.checkAbort();

      // APPLICATION_INITIALIZING
      failingStage = 'application_initializing';
      this.emit(
        'application_initializing',
        'Registering applications and WryxOS runtime services…',
        'info',
      );
      const { appManager } = await import('./applications');
      await appManager.loadApplications();
      const { packageManager } = await import('./packages');
      await packageManager.initialize();
      await this.seedProcessTable();
      this.emit(
        'application_initializing',
        `Applications registered · ${appManager.getAllManifests().length} manifests`,
        'ok',
      );
      this.checkAbort();

      // DESKTOP_LOADING
      failingStage = 'desktop_loading';
      this.emit('desktop_loading', 'Starting the WryxWM compositor and desktop shell…', 'info');
      await this.ensureLifecycleHooks();
      const { lifecycleManager } = await import('./lifecycle');
      if (!lifecycleManager.isRunning()) await lifecycleManager.boot();
      this.emit('desktop_loading', 'Desktop session ready', 'ok');
      this.checkAbort();

      this.emit('ready', `WryxOS ready · ${BOOT_MODE_INFO[target].label}`, 'ok');
      return { ok: true, stage: 'ready', mode: target, recovered: false, environment };
    } catch (error) {
      if (this.abortRequested) {
        this.abortRequested = false;
        this.emit('power_on', 'Boot aborted by user', 'warn');
        return {
          ok: false,
          stage: 'power_on',
          mode: target,
          error: 'Boot aborted',
          recovered: false,
          environment: this.environment,
        };
      }

      const failure = messageOf(error);
      this.emit(
        'boot_failed',
        `Boot failed during ${BOOT_STAGE_LABELS[failingStage].toLowerCase()}`,
        'error',
        failure,
      );

      const recovered = await this.attemptRecovery(target, failure);
      if (recovered) {
        this.emit('ready', 'WryxOS ready · recovered from boot failure', 'warn');
        return {
          ok: true,
          stage: 'ready',
          mode: target,
          recovered: true,
          environment: this.environment,
        };
      }

      return {
        ok: false,
        stage: 'boot_failed',
        mode: target,
        error: failure,
        recovered: false,
        environment: this.environment,
      };
    }
  }

  private async initCore(environment: BootEnvironmentReport): Promise<void> {
    await this.withRetry('core_initializing', 'Initialize KERNEXT core', async () => {
      const core = await import('../lib/wryxosCore');
      if (!core.coreReady()) {
        const loaded = await this.withTimeout(core.initWryxCore(), this.config.wasmTimeoutMs);
        if (!loaded) throw new Error('KERNEXT core artifact could not be instantiated');
      }
      if (core.wasm) {
        const { memoryManager } = await import('./memory');
        memoryManager.setWasmMemory(core.wasm.memory);
      }
      const { fsApiVersion } = await import('./kernextWasm');
      environment.fsApiVersion = await fsApiVersion();
    });
  }

  private async initFilesystem(
    target: BootMode,
    environment: BootEnvironmentReport,
  ): Promise<void> {
    this.emit('filesystem_initializing', 'Mounting WryxFS storage backends…', 'info');
    const storage = await import('../storage');

    try {
      const backend = await this.withTimeout(
        storage.initStorage(),
        this.config.storageTimeoutMs,
      );
      environment.storageBackend = backend;
      const status = await storage.getStatus().catch(() => null);
      environment.storageAvailable = status?.available ?? false;
      environment.storageQuota = status?.quota ?? null;
      this.emit(
        'filesystem_initializing',
        `Storage backend active · ${backend}`,
        status?.available === false ? 'warn' : 'ok',
      );
    } catch (error) {
      environment.storageAvailable = false;
      this.emit(
        'filesystem_initializing',
        `Persistent storage unavailable (${messageOf(error)}) — running from the in-memory filesystem`,
        'warn',
      );
    }

    if (target === 'recovery') {
      this.emit(
        'filesystem_initializing',
        'Recovery mode · snapshot restore is deferred until you choose a recovery point',
        'warn',
      );
      return;
    }

    try {
      const snapshot = await storage.loadSnapshot();
      if (!snapshot) {
        this.emit(
          'filesystem_initializing',
          'No saved snapshot · seeding a fresh WryxFS',
          'warn',
        );
        return;
      }
      await storage.restoreFromSnapshot(snapshot);
      environment.snapshotRestored = true;
      const directories = Array.isArray(snapshot.entries) ? snapshot.entries.length : 0;
      const files = Array.isArray(snapshot.files) ? snapshot.files.length : 0;
      this.emit(
        'filesystem_initializing',
        `WryxFS restored from snapshot · ${directories} directories, ${files} files`,
        'ok',
      );
    } catch (error) {
      this.emit(
        'filesystem_initializing',
        `Snapshot restore skipped (${messageOf(error)}) — existing user data left untouched`,
        'warn',
      );
    }
  }

  private async initServices(target: BootMode): Promise<void> {
    this.emit('service_initializing', 'Registering system services…', 'info');
    await this.registerServices(target);

    const essentialOnly = target === 'safe' || target === 'recovery';
    try {
      const running = await this.startServices(target);
      this.emit(
        'service_initializing',
        `Services running · ${running} active${essentialOnly ? ' (essential set)' : ''}`,
        'ok',
      );
    } catch (error) {
      if (essentialOnly) {
        this.emit(
          'service_initializing',
          `Some services failed to start (${messageOf(error)}) — Safe Mode continues`,
          'warn',
        );
      } else {
        throw error;
      }
    }
  }

  private async registerServices(target: BootMode): Promise<void> {
    const { serviceManager } = await import('./services');
    const essentialOnly = target === 'safe' || target === 'recovery';

    this.ensureService(serviceManager, {
      name: 'filesystem',
      dependencies: [],
      start: async () => {
        const { initStorage } = await import('../storage');
        await initStorage();
      },
      stop: async () => {
        const { persistSnapshot } = await import('../storage');
        await persistSnapshot();
      },
      healthCheck: async () => {
        const { getStatus } = await import('../storage');
        const status = await getStatus();
        return {
          healthy: status.available,
          message: status.available
            ? 'Storage backend operational'
            : 'Storage backend unavailable',
          lastCheck: Date.now(),
          checks: { storage: status.available },
        };
      },
      restartPolicy: 'always',
      maxRestarts: 3,
    });

    this.ensureService(serviceManager, {
      name: 'process-manager',
      dependencies: [],
      start: async () => {
        // The process manager is a singleton; nothing to start.
      },
      stop: async () => {
        const { processManager } = await import('./process');
        processManager.killAll();
      },
      healthCheck: async () => {
        const { processManager } = await import('./process');
        const stats = processManager.getStats();
        return {
          healthy: stats.total < 240,
          message: `Processes: ${stats.total} (running: ${stats.running})`,
          lastCheck: Date.now(),
          checks: { processCount: stats.total < 240 },
        };
      },
      restartPolicy: 'on-failure',
    });

    if (essentialOnly) {
      // A previous full boot may have registered optional services; leave them
      // out of the essential set so Safe/Recovery really start the minimum.
      const optional = serviceManager.getStatus('resource-monitor');
      if (optional && optional.state === 'stopped') {
        try {
          serviceManager.unregister('resource-monitor');
        } catch {
          // Keep the registration if it cannot be removed.
        }
      }
      return;
    }

    this.ensureService(serviceManager, {
      name: 'resource-monitor',
      dependencies: ['process-manager', 'filesystem'],
      start: async () => {
        const { resourceMonitor } = await import('./monitor');
        resourceMonitor.startMonitoring(2000);
      },
      stop: async () => {
        const { resourceMonitor } = await import('./monitor');
        resourceMonitor.stopMonitoring();
      },
      healthCheck: async () => ({
        healthy: true,
        message: 'Resource monitor running',
        lastCheck: Date.now(),
        checks: { monitoring: true },
      }),
      restartPolicy: 'always',
    });
  }

  private async startServices(target: BootMode): Promise<number> {
    const { serviceManager } = await import('./services');
    await this.withTimeout(serviceManager.startAll(), this.config.serviceTimeoutMs);
    if (target !== 'safe' && target !== 'recovery') {
      serviceManager.startHealthChecks(30000);
    }
    return serviceManager.getAllStatuses().filter((status) => status.state === 'running').length;
  }

  private ensureService(manager: ServiceManager, config: ServiceConfig): void {
    const existing = manager.getStatus(config.name);
    if (existing && existing.state !== 'stopped') return;
    if (existing) {
      try {
        manager.unregister(config.name);
      } catch {
        // A service that cannot be unregistered keeps its previous definition.
      }
    }
    try {
      manager.register(config);
    } catch (error) {
      this.emit(
        'service_initializing',
        `Service ${config.name} could not be registered: ${messageOf(error)}`,
        'warn',
      );
    }
  }

  private async seedProcessTable(): Promise<void> {
    const { processManager } = await import('./process');
    const stats = processManager.getStats();
    if (stats.running > 0) return;
    if (stats.total > 0) {
      // Previous session left terminated rows behind; clear before re-seeding.
      processManager.clear();
    }

    const { INITIAL_PROCESSES } = await import('../data/initialFs');
    for (const process of INITIAL_PROCESSES) {
      const created = await processManager.createProcess({
        name: process.name,
        command: process.command,
        type: 'system',
        ppid: 1,
      });
      created.state = 'running';
      created.startedAt = Date.now();
      // Host CPU/memory figures are not available for these seeded entries;
      // leave accounting at zero until real measurements are recorded.
      created.cpuTimeMs = 0;
      created.memoryBytes = 0;
    }
  }

  /** Attempt the real WryxBridge connection in Linux Integration mode. */
  private async connectLinuxBridge(environment: BootEnvironmentReport): Promise<void> {
    this.emit('service_initializing', 'Connecting to the WryxBridge companion…', 'info');
    const bridge = await import('./companion');
    try {
      const secure = typeof window !== 'undefined' && window.location.protocol === 'https:';
      await this.withTimeout(bridge.initializeCompanion({ secure }), 4500);
      if (!bridge.isConnected()) {
        this.emit(
          'service_initializing',
          'WryxBridge is not reachable — Linux integration starts in Native Mode',
          'warn',
        );
        return;
      }

      environment.companion = 'connected';
      let status = bridge.getStatus();
      if (!status.paired) {
        const pairing = await this.withTimeout(bridge.ensurePaired(), 3500);
        if (!pairing.success) {
          if (pairing.pending) {
            this.emit(
              'service_initializing',
              'WryxBridge connected and awaiting pairing code approval in Settings → System Integration',
              'info',
            );
          } else {
            this.emit(
              'service_initializing',
              `WryxBridge connected but pairing failed (${pairing.error ?? 'unknown error'})`,
              'warn',
            );
          }
          return;
        }
        status = bridge.getStatus();
      }
      this.emit(
        'service_initializing',
        `WryxBridge connected${status.protocolVersion ? ` · protocol ${status.protocolVersion}` : ''}${status.paired ? ' · paired' : ''}`,
        'ok',
      );

      const wsl = await this.withTimeout(bridge.listWslDistros(), 5000);
      environment.wslAvailable = wsl.available;
      environment.wslDistros = wsl.distros.map((distro) => distro.name);
      if (!wsl.available) {
        this.emit(
          'service_initializing',
          `WSL unavailable: ${wsl.error ?? 'not installed on the host'}`,
          'warn',
        );
      } else if (wsl.distros.length === 0) {
        this.emit(
          'service_initializing',
          'WSL is installed but no Linux distributions are installed',
          'warn',
        );
      } else {
        const names = wsl.distros
          .map((distro) => `${distro.name}${distro.isDefault ? ' (default)' : ''}`)
          .join(', ');
        this.emit('service_initializing', `WSL distributions: ${names}`, 'ok');
      }
    } catch (error) {
      // Stop the background reconnect loop started by initializeCompanion.
      void bridge.disconnect().catch(() => {});
      this.emit(
        'service_initializing',
        `WryxBridge unavailable (${messageOf(error)}) — continuing in Native Mode`,
        'warn',
      );
    }
  }

  /** Register lifecycle hooks once; hooks survive Dev Zone remounts. */
  private async ensureLifecycleHooks(): Promise<void> {
    if (this.hooksRegistered) return;
    const { lifecycleManager } = await import('./lifecycle');

    lifecycleManager.registerShutdownHook(async () => {
      const { resourceMonitor } = await import('./monitor');
      const { serviceManager } = await import('./services');
      const { stopPeriodicSync } = await import('../storage');
      const companion = await import('./companion');
      resourceMonitor.stopMonitoring();
      serviceManager.stopHealthChecks();
      stopPeriodicSync();
      try {
        if (companion.isConnected()) await companion.disconnect();
      } catch {
        // Companion connection may already be closed.
      }
      try {
        await serviceManager.stopAll();
      } catch {
        // Services may already be stopped.
      }
    });

    lifecycleManager.registerSuspendHook(async () => {
      const { persistSnapshot } = await import('../storage');
      const { resourceMonitor } = await import('./monitor');
      const { serviceManager } = await import('./services');
      try {
        await persistSnapshot();
      } catch {
        // Persistence is best-effort during suspend.
      }
      resourceMonitor.stopMonitoring();
      serviceManager.stopHealthChecks();
    });

    lifecycleManager.registerResumeHook(async () => {
      if (this.mode === 'safe' || this.mode === 'recovery') return;
      const { resourceMonitor } = await import('./monitor');
      const { serviceManager } = await import('./services');
      resourceMonitor.startMonitoring(2000);
      serviceManager.startHealthChecks(30000);
    });

    this.hooksRegistered = true;
  }

  /**
   * Bounded recovery pass: repair the boot configuration, verify the
   * filesystem answers, restart services and bring the lifecycle online.
   * It reports what it actually managed to do.
   */
  private async attemptRecovery(target: BootMode, failure: string): Promise<boolean> {
    this.emit('recovery', 'Recovery environment engaged — inspecting the failure', 'warn', failure);

    try {
      const repaired = saveBootPreferences(loadBootPreferences());
      this.emit(
        'recovery',
        `Boot configuration re-validated · default ${BOOT_MODE_INFO[repaired.defaultMode].shortLabel}`,
        'ok',
      );

      const { listDirectory } = await import('./fs');
      const root = await listDirectory('/');
      this.emit('recovery', `WryxFS integrity check passed · ${root.length} entries in /`, 'ok');

      const { serviceManager } = await import('./services');
      try {
        await serviceManager.stopAll();
      } catch {
        // Services may only be partially started; continue with the restart.
      }
      await this.registerServices(target);
      const running = await this.startServices(target);
      this.emit('recovery', `System services restarted · ${running} active`, 'ok');

      const { lifecycleManager } = await import('./lifecycle');
      if (!lifecycleManager.isRunning()) await lifecycleManager.boot();
      this.emit('recovery', 'Recovery complete — the desktop can start', 'ok');
      return true;
    } catch (error) {
      this.emit('recovery', `Recovery could not complete: ${messageOf(error)}`, 'error');
      return false;
    }
  }

  private async withRetry(
    stage: BootStage,
    message: string,
    operation: () => Promise<void>,
  ): Promise<void> {
    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= this.config.maxRetries; attempt++) {
      try {
        await operation();
        return;
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        if (attempt < this.config.maxRetries) {
          this.emit(
            stage,
            `${message} · retry ${attempt + 1}/${this.config.maxRetries}`,
            'warn',
            lastError.message,
          );
          await this.sleep(this.config.retryDelayMs * (attempt + 1));
          this.checkAbort();
        }
      }
    }

    throw lastError ?? new Error(`${message} failed after ${this.config.maxRetries} retries`);
  }

  private async withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | null = null;
    try {
      return await Promise.race([
        promise,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error(`Operation timed out after ${ms}ms`)), ms);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

// Singleton instance
export const bootManager = new BootManager();
