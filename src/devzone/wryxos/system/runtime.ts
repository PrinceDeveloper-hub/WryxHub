//! WryxOS Application Runtime
//!
//! Executes browser-native applications (React, HTML, WASM, Workers)
//! with sandboxing, permission enforcement, and lifecycle management.

import { appManager, AppManifest, AppInstallation, AppInstance } from './applications';
import { processManager, ProcessInfo } from './process';
import { memoryManager } from './memory';
import { eventBus } from './events';
import * as fs from './fs';

export type RuntimeEnvironment = 'main' | 'worker' | 'iframe';

export interface RuntimeContext {
  appId: string;
  manifest: AppManifest;
  installation: AppInstallation;
  process: ProcessInfo;
  environment: RuntimeEnvironment;
  permissions: Set<string>;
  storage: {
    read: (path: string) => Promise<string | null>;
    write: (path: string, content: string) => Promise<boolean>;
    list: (path: string) => Promise<Array<{ name: string; kind: 'file' | 'directory' }>>;
    createDir: (path: string) => Promise<boolean>;
    delete: (path: string) => Promise<boolean>;
  };
  memory: {
    allocate: (bytes: number) => boolean;
    deallocate: (bytes: number) => void;
    getLimit: () => number;
    getUsed: () => number;
  };
  ipc: {
    send: (target: string, message: any) => Promise<void>;
    onMessage: (handler: (source: string, message: any) => void) => () => void;
    dispose: () => void;
  };
  log: (level: 'info' | 'warn' | 'error', message: string, meta?: any) => void;
  /** Optional DOM container supplied by a desktop window for html apps. */
  mountElement?: HTMLElement;
}

type AppRunner = (context: RuntimeContext) => Promise<void>;

const runners: Map<string, AppRunner> = new Map();

export function registerRunner(type: string, runner: AppRunner): void {
  runners.set(type, runner);
}

export async function runApplication(appId: string): Promise<AppInstance> {
  const installation = appManager.getInstallation(appId);
  if (!installation) throw new Error(`Application ${appId} not installed`);
  if (!installation.enabled) throw new Error(`Application ${appId} is disabled`);

  const manifest = installation.manifest;

  const runner = runners.get(manifest.type);
  if (!runner) {
    throw new Error(`No runner registered for type: ${manifest.type}`);
  }

  // Create process
  const process = await processManager.createProcess({
    name: manifest.name,
    command: manifest.entryPoint,
    type: 'application',
    memoryLimit: manifest.memoryLimit,
  });

  await processManager.startProcess(process.pid);

  // Set process memory limit
  if (manifest.memoryLimit) {
    memoryManager.setProcessMemoryLimit(process.pid, manifest.memoryLimit);
  }

  // Build permission set
  const permissions = new Set(manifest.permissions);

  // Build runtime context
  const context: RuntimeContext = {
    appId,
    manifest,
    installation,
    process,
    environment: 'main',
    permissions,
    storage: {
      read: async (path: string) => {
        try {
          const result = await fs.readFile(path);
          return result.content;
        } catch {
          return null;
        }
      },
      write: async (path: string, content: string) => {
        try {
          await fs.writeFile(path, content);
          return true;
        } catch {
          return false;
        }
      },
      list: async (path: string) => {
        try {
          const entries = await fs.listDirectory(path);
          return entries.map((e: any) => ({ name: e.name, kind: e.type === 'dir' ? 'directory' : 'file' }));
        } catch {
          return [];
        }
      },
      createDir: async (path: string) => {
        try {
          await fs.createDirectory(path);
          return true;
        } catch {
          return false;
        }
      },
      delete: async (path: string) => {
        try {
          await fs.deleteFile(path);
          return true;
        } catch {
          return false;
        }
      },
    },
    memory: {
      allocate: (bytes) => memoryManager.allocate(bytes, process.pid),
      deallocate: (bytes) => memoryManager.deallocate(bytes, process.pid),
      getLimit: () => memoryManager.getProcessMemory(process.pid)?.limit ?? 0,
      getUsed: () => memoryManager.getProcessMemory(process.pid)?.bytes ?? 0,
    },
    ipc: createIPC(appId, permissions),
    log: (level, message, meta) => {
      const prefix = `[${manifest.name}]`;
      switch (level) {
        case 'info': console.info(prefix, message, meta ?? ''); break;
        case 'warn': console.warn(prefix, message, meta ?? ''); break;
        case 'error': console.error(prefix, message, meta ?? ''); break;
      }
    },
  };

  const instance: AppInstance = {
    installation,
    pid: process.pid,
    state: 'starting',
    startedAt: Date.now(),
  };

  try {
    instance.state = 'running';
    await runner(context);
    instance.state = 'completed';
  } catch (err) {
    instance.state = 'crashed';
    throw err;
  } finally {
    context.ipc.dispose();
    await processManager.terminateProcess(process.pid).catch(() => {});
  }

  return instance;
}

function createIPC(appId: string, permissions: Set<string>): RuntimeContext['ipc'] {
  const disposers = new Set<() => void>();
  const source = `app:${appId}`;

  return {
    send: async (target: string, message: any) => {
      if (!permissions.has('ipc.send')) {
        throw new Error(`Permission denied: ipc.send (application ${appId})`);
      }
      if (!/^[a-z0-9][a-z0-9-]*$/.test(target)) {
        throw new Error(`Invalid IPC target application: ${target}`);
      }
      if (target === appId) {
        throw new Error('An application cannot send an IPC message to itself');
      }
      // The event bus validates the channel and payload (serialisable, bounded).
      eventBus.publish(`app:${target}:message`, message, { source });
    },
    onMessage: (handler: (sourceId: string, message: any) => void) => {
      if (!permissions.has('ipc.receive')) {
        throw new Error(`Permission denied: ipc.receive (application ${appId})`);
      }
      if (typeof handler !== 'function') throw new Error('IPC handler must be a function');
      const unsubscribe = eventBus.subscribe(`app:${appId}:message`, (event) => {
        if (event.source === source) return;
        const sender = event.source.startsWith('app:') ? event.source.slice(4) : event.source;
        try {
          handler(sender, event.payload);
        } catch {
          // A handler failure must not take down the bus.
        }
      });
      const disposer = () => {
        unsubscribe();
        disposers.delete(disposer);
      };
      disposers.add(disposer);
      return disposer;
    },
    dispose: () => {
      for (const disposer of Array.from(disposers)) disposer();
    },
  };
}

// Built-in runners

// React app runner - built-in WryxOS apps are mounted by the desktop shell.
// There is no dynamic component loader for third-party React bundles in this
// build, so the runner reports that honestly instead of simulating a launch.
export async function runReactApp(context: RuntimeContext): Promise<void> {
  throw new Error(
    `React app runner cannot load "${context.manifest.entryPoint}": built-in WryxOS apps are mounted by the desktop shell and third-party React bundles are not supported in this build`,
  );
}

// HTML app runner - loads an HTML document in a sandboxed iframe inside a
// caller-provided window container.
export async function runHtmlApp(context: RuntimeContext): Promise<void> {
  context.log('info', `Starting HTML app: ${context.manifest.entryPoint}`);
  const host = context.mountElement;
  if (!host || typeof document === 'undefined') {
    throw new Error(`HTML app "${context.manifest.name}" needs a desktop window mount container`);
  }

  const iframe = document.createElement('iframe');
  iframe.src = context.manifest.entryPoint;
  iframe.title = context.manifest.name;
  iframe.style.width = '100%';
  iframe.style.height = '100%';
  iframe.style.border = 'none';
  iframe.sandbox.add('allow-scripts', 'allow-same-origin', 'allow-forms');
  host.appendChild(iframe);

  context.log('info', `HTML app ${context.manifest.name} mounted`);
}

// WASM app runner - instantiates a WASM module
export async function runWasmApp(context: RuntimeContext): Promise<void> {
  context.log('info', `Starting WASM app: ${context.manifest.entryPoint}`);

  try {
    const response = await fetch(context.manifest.entryPoint);
    if (!response.ok) {
      throw new Error(`WASM module fetch failed: ${response.status} ${response.statusText}`);
    }
    const bytes = await response.arrayBuffer();
    const { instance } = await WebAssembly.instantiate(bytes, {
      env: {
        memory: new WebAssembly.Memory({ initial: 10, maximum: 100 }),
        // Host functions would be provided here
      },
    });

    // Call exported start function if present
    if (typeof instance.exports._start === 'function') {
      instance.exports._start();
    } else if (typeof instance.exports.main === 'function') {
      instance.exports.main();
    }

    context.log('info', `WASM app ${context.manifest.name} started`);
  } catch (err) {
    context.log('error', `Failed to start WASM app: ${err}`);
    throw err;
  }
}

// Worker app runner - spawns a Web Worker
export async function runWorkerApp(context: RuntimeContext): Promise<void> {
  context.log('info', `Starting Worker app: ${context.manifest.entryPoint}`);

  const worker = new Worker(context.manifest.entryPoint, { type: 'module' });

  worker.onmessage = (event) => {
    if (event.data?.type === 'log') {
      context.log(event.data.level, event.data.message, event.data.meta);
    } else if (event.data?.type === 'memory') {
      memoryManager.updateProcessMemory(context.process.pid, event.data.bytes);
    }
  };

  worker.onerror = (error) => {
    context.log('error', `Worker error: ${error.message}`);
  };

  // Store worker reference for cleanup
  (context.process as any).worker = worker;

  // Send init message with permissions
  worker.postMessage({
    type: 'init',
    appId: context.appId,
    permissions: Array.from(context.permissions),
    memoryLimit: context.manifest.memoryLimit,
  });

  context.log('info', `Worker app ${context.manifest.name} spawned`);
}

// Register default runners
registerRunner('react', runReactApp);
registerRunner('html', runHtmlApp);
registerRunner('wasm', runWasmApp);
registerRunner('worker', runWorkerApp);

// Permission checking utilities
export function hasPermission(context: RuntimeContext, permission: string): boolean {
  return context.permissions.has(permission);
}

export function requirePermission(context: RuntimeContext, permission: string): void {
  if (!hasPermission(context, permission)) {
    throw new Error(`Permission denied: ${permission}`);
  }
}

// Resource limit enforcement
export function checkMemoryLimit(context: RuntimeContext): boolean {
  const used = context.memory.getUsed();
  const limit = context.memory.getLimit();
  return limit === 0 || used < limit;
}

export function enforceMemoryLimit(context: RuntimeContext): void {
  if (!checkMemoryLimit(context)) {
    throw new Error(`Memory limit exceeded: ${context.memory.getUsed()} / ${context.memory.getLimit()}`);
  }
}
