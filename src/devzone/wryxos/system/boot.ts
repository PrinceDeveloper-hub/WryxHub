//! WryxOS Boot Manager
//!
//! Manages the boot sequence with defined states, retries, and recovery.

export type BootState =
  | 'offline'
  | 'initializing'
  | 'loading_wasm'
  | 'mounting_storage'
  | 'restoring_filesystem'
  | 'initializing_services'
  | 'loading_applications'
  | 'restoring_desktop'
  | 'ready'
  | 'running'
  | 'recovery'
  | 'error';

export interface BootEvent {
  state: BootState;
  timestamp: number;
  message?: string;
  error?: string;
}

export interface BootManagerConfig {
  maxRetries: number;
  retryDelayMs: number;
  wasmTimeoutMs: number;
  storageTimeoutMs: number;
  serviceTimeoutMs: number;
}

const DEFAULT_CONFIG: BootManagerConfig = {
  maxRetries: 3,
  retryDelayMs: 1000,
  wasmTimeoutMs: 8000,
  storageTimeoutMs: 5000,
  serviceTimeoutMs: 3000,
};

type BootListener = (event: BootEvent) => void;

export class BootManager {
  private state: BootState = 'offline';
  private config: BootManagerConfig;
  private listeners: Set<BootListener> = new Set();
  private abortController: AbortController | null = null;

  constructor(config?: Partial<BootManagerConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  getState(): BootState {
    return this.state;
  }

  subscribe(listener: BootListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(event: BootEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // Ignore listener errors
      }
    }
  }

  private transition(newState: BootState, message?: string, error?: string): void {
    this.state = newState;
    this.emit({ state: newState, timestamp: Date.now(), message, error });
  }

  async boot(): Promise<void> {
    this.abortController = new AbortController();

    try {
      await this.runBootSequence();
    } catch (err) {
      if (!this.abortController?.signal.aborted) {
        await this.handleBootError(err);
      }
      throw err;
    }
  }

  private async runBootSequence(): Promise<void> {
    // 1. Initializing
    this.transition('initializing', 'Initializing WryxOS...');

    // 2. Load WASM core
    await this.withRetry('loading_wasm', 'Loading KERNEXT WASM core...', async () => {
      const { initWryxCore, coreReady } = await import('../lib/wryxosCore');
      if (!coreReady()) {
        await this.withTimeout(initWryxCore(), this.config.wasmTimeoutMs);
      }
    });

    // 3. Mount storage
    await this.withRetry('mounting_storage', 'Mounting persistent storage...', async () => {
      const { initStorage } = await import('../storage');
      await this.withTimeout(initStorage(), this.config.storageTimeoutMs);
    });

    // 4. Restore filesystem
    await this.withRetry('restoring_filesystem', 'Restoring filesystem from snapshot...', async () => {
      const { loadSnapshot, restoreFromSnapshot } = await import('../storage');
      const snapshot = await loadSnapshot();
      if (snapshot) {
        await restoreFromSnapshot(snapshot);
      }
    });

    // 5. Initialize services
    await this.withRetry('initializing_services', 'Initializing system services...', async () => {
      const { serviceManager } = await import('./services');
      await serviceManager.startAll();
    });

    // 6. Load applications
    await this.withRetry('loading_applications', 'Loading applications...', async () => {
      const { appManager } = await import('./applications');
      await appManager.loadApplications();
    });

    // 7. Restore desktop session
    this.transition('restoring_desktop', 'Restoring desktop session...');
    // Desktop restoration handled by App.tsx

    // 8. Ready
    this.transition('ready', 'WryxOS ready');
    this.transition('running', 'WryxOS running');
  }

  private async withRetry(
    state: BootState,
    message: string,
    operation: () => Promise<void>
  ): Promise<void> {
    this.transition(state, message);
    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= this.config.maxRetries; attempt++) {
      try {
        await operation();
        return;
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));

        if (attempt < this.config.maxRetries) {
          this.transition(state, `${message} Retry ${attempt + 1}/${this.config.maxRetries}...`, lastError.message);
          await this.sleep(this.config.retryDelayMs * (attempt + 1));
        }
      }
    }

    throw lastError || new Error(`Failed after ${this.config.maxRetries} retries`);
  }

  private async withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
    return Promise.race([
      promise,
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error(`Operation timed out after ${ms}ms`)), ms)
      ),
    ]);
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  private async handleBootError(err: unknown): Promise<void> {
    const error = err instanceof Error ? err : new Error(String(err));
    this.transition('error', 'Boot failed', error.message);

    // Attempt recovery
    await this.attemptRecovery(error);
  }

  private async attemptRecovery(error: Error): Promise<void> {
    this.transition('recovery', 'Attempting recovery...');

    try {
      // Try to restore from last known good snapshot
      const { loadSnapshot, restoreFromSnapshot } = await import('../storage');
      const snapshot = await loadSnapshot();
      if (snapshot) {
        await restoreFromSnapshot(snapshot);
        this.transition('ready', 'Recovered from snapshot');
        this.transition('running', 'WryxOS running (recovered)');
        return;
      }
    } catch {
      // Recovery failed
    }

    this.transition('error', 'Recovery failed', error.message);
  }

  abort(): void {
    this.abortController?.abort();
    this.transition('offline', 'Boot aborted');
  }

  reset(): void {
    this.state = 'offline';
  }
}

// Singleton instance
export const bootManager = new BootManager();
