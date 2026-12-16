//! WryxOS Lifecycle Manager
//!
//! Manages system lifecycle: boot, restart, shutdown, suspend, resume, recovery.

export type LifecycleState =
  | 'booting'
  | 'running'
  | 'suspending'
  | 'suspended'
  | 'resuming'
  | 'restarting'
  | 'shutting_down'
  | 'offline'
  | 'recovery';

export interface LifecycleEvent {
  state: LifecycleState;
  timestamp: number;
  previousState?: LifecycleState;
  reason?: string;
}

type LifecycleListener = (event: LifecycleEvent) => void;

export class LifecycleManager {
  private state: LifecycleState = 'offline';
  private listeners: Set<LifecycleListener> = new Set();
  private shutdownHooks: Array<() => Promise<void>> = [];
  private suspendHooks: Array<() => Promise<void>> = [];
  private resumeHooks: Array<() => Promise<void>> = [];

  getState(): LifecycleState {
    return this.state;
  }

  isRunning(): boolean {
    return this.state === 'running';
  }

  isSuspended(): boolean {
    return this.state === 'suspended';
  }

  subscribe(listener: LifecycleListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(event: LifecycleEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // Ignore listener errors
      }
    }
  }

  private transition(newState: LifecycleState, reason?: string): void {
    const previousState = this.state;
    this.state = newState;
    this.emit({ state: newState, timestamp: Date.now(), previousState, reason });
  }

  async boot(): Promise<void> {
    if (this.state !== 'offline') return;
    this.transition('booting', 'System boot initiated');

    // Boot sequence handled by BootManager
    // This is called after boot completes
    this.transition('running', 'Boot completed');
  }

  async restart(reason = 'User requested restart'): Promise<void> {
    if (this.state === 'restarting' || this.state === 'shutting_down') return;

    this.transition('restarting', reason);

    // Run shutdown hooks
    await this.runShutdownHooks();

    // Brief pause then boot
    await this.sleep(500);
    await this.boot();
  }

  async shutdown(reason = 'User requested shutdown'): Promise<void> {
    if (this.state === 'shutting_down' || this.state === 'offline') return;

    this.transition('shutting_down', reason);

    // Persist state before shutdown
    try {
      const { persistSnapshot } = await import('../storage');
      await persistSnapshot();
    } catch {
      // Ignore persistence errors during shutdown
    }

    // Run shutdown hooks
    await this.runShutdownHooks();

    this.transition('offline', reason);
  }

  async suspend(reason = 'System suspend'): Promise<void> {
    if (this.state !== 'running') return;

    this.transition('suspending', reason);

    // Run suspend hooks
    for (const hook of this.suspendHooks) {
      try {
        await hook();
      } catch (err) {
        console.error('Suspend hook failed:', err);
      }
    }

    this.transition('suspended', reason);
  }

  async resume(reason = 'System resume'): Promise<void> {
    if (this.state !== 'suspended') return;

    this.transition('resuming', reason);

    // Run resume hooks
    for (const hook of this.resumeHooks) {
      try {
        await hook();
      } catch (err) {
        console.error('Resume hook failed:', err);
      }
    }

    this.transition('running', reason);
  }

  async enterRecovery(reason = 'System recovery'): Promise<void> {
    this.transition('recovery', reason);
  }

  async exitRecovery(): Promise<void> {
    if (this.state !== 'recovery') return;
    await this.boot();
  }

  private async runShutdownHooks(): Promise<void> {
    for (const hook of this.shutdownHooks) {
      try {
        await hook();
      } catch (err) {
        console.error('Shutdown hook failed:', err);
      }
    }
  }

  registerShutdownHook(hook: () => Promise<void>): () => void {
    this.shutdownHooks.push(hook);
    return () => {
      const idx = this.shutdownHooks.indexOf(hook);
      if (idx >= 0) this.shutdownHooks.splice(idx, 1);
    };
  }

  registerSuspendHook(hook: () => Promise<void>): () => void {
    this.suspendHooks.push(hook);
    return () => {
      const idx = this.suspendHooks.indexOf(hook);
      if (idx >= 0) this.suspendHooks.splice(idx, 1);
    };
  }

  registerResumeHook(hook: () => Promise<void>): () => void {
    this.resumeHooks.push(hook);
    return () => {
      const idx = this.resumeHooks.indexOf(hook);
      if (idx >= 0) this.resumeHooks.splice(idx, 1);
    };
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

// Singleton instance
export const lifecycleManager = new LifecycleManager();
