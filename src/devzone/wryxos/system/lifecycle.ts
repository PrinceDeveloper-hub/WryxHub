//! WryxOS Lifecycle Manager
//!
//! Manages system lifecycle: boot, restart, shutdown, suspend, resume, recovery.
//! Transitions run registered hooks, persist filesystem/session state and are
//! recorded so the lifecycle survives reloads and restart requests are real
//! (shutdown hooks + a fresh boot sequence), not timers.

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

export const LIFECYCLE_STATES: LifecycleState[] = [
  'booting',
  'running',
  'suspending',
  'suspended',
  'resuming',
  'restarting',
  'shutting_down',
  'offline',
  'recovery',
];

export interface LifecycleEvent {
  state: LifecycleState;
  timestamp: number;
  previousState?: LifecycleState;
  reason?: string;
}

type LifecycleListener = (event: LifecycleEvent) => void;

export interface LifecycleSession {
  version: 1;
  savedAt: number;
  state: LifecycleState;
  reason?: string;
  uptimeMs: number;
  bootMode?: string;
  services: string[];
}

const SESSION_KEY = 'wryxos-lifecycle-session-v1';
const MAX_HISTORY = 50;
const MAX_SERVICES = 64;

function browserStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    // Storage can throw in private mode or when disabled by policy.
    return null;
  }
}

function isLifecycleState(value: unknown): value is LifecycleState {
  return typeof value === 'string' && (LIFECYCLE_STATES as string[]).includes(value);
}

/** Validate a persisted session record; returns null when the shape is invalid. */
export function sanitizeLifecycleSession(raw: unknown): LifecycleSession | null {
  if (!raw || typeof raw !== 'object') return null;
  const source = raw as Record<string, unknown>;
  if (!isLifecycleState(source.state)) return null;

  const savedAt =
    typeof source.savedAt === 'number' && Number.isFinite(source.savedAt) && source.savedAt > 0
      ? source.savedAt
      : Date.now();
  const uptimeMs =
    typeof source.uptimeMs === 'number' && Number.isFinite(source.uptimeMs) && source.uptimeMs >= 0
      ? source.uptimeMs
      : 0;
  const services = Array.isArray(source.services)
    ? source.services
        .filter((entry): entry is string => typeof entry === 'string' && entry.length > 0)
        .slice(0, MAX_SERVICES)
    : [];

  return {
    version: 1,
    savedAt,
    state: source.state,
    reason: typeof source.reason === 'string' ? source.reason.slice(0, 240) : undefined,
    uptimeMs,
    bootMode: typeof source.bootMode === 'string' ? source.bootMode.slice(0, 32) : undefined,
    services,
  };
}

export function loadLifecycleSession(): LifecycleSession | null {
  const store = browserStorage();
  if (!store) return null;
  try {
    const raw = store.getItem(SESSION_KEY);
    if (!raw) return null;
    return sanitizeLifecycleSession(JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

export function saveLifecycleSession(session: LifecycleSession): void {
  const store = browserStorage();
  if (!store) return;
  try {
    store.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Persistence is best-effort; lifecycle continues in memory.
  }
}

export function clearLifecycleSession(): void {
  const store = browserStorage();
  if (!store) return;
  try {
    store.removeItem(SESSION_KEY);
  } catch {
    // Ignore.
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export class LifecycleManager {
  private state: LifecycleState = 'offline';
  private previousState: LifecycleState | undefined;
  private lastTransitionAt = 0;
  private bootStartedAt: number | null = null;
  private listeners: Set<LifecycleListener> = new Set();
  private history: LifecycleEvent[] = [];
  private bootHooks: Array<() => Promise<void>> = [];
  private shutdownHooks: Array<() => Promise<void>> = [];
  private suspendHooks: Array<() => Promise<void>> = [];
  private resumeHooks: Array<(session: LifecycleSession | null) => Promise<void>> = [];

  getState(): LifecycleState {
    return this.state;
  }

  getPreviousState(): LifecycleState | undefined {
    return this.previousState;
  }

  getLastTransitionAt(): number {
    return this.lastTransitionAt;
  }

  getUptime(): number {
    if (this.bootStartedAt === null) return 0;
    return Math.max(0, Date.now() - this.bootStartedAt);
  }

  getHistory(): LifecycleEvent[] {
    return [...this.history];
  }

  getSession(): LifecycleSession | null {
    return loadLifecycleSession();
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
    this.previousState = previousState;
    this.lastTransitionAt = Date.now();

    if (newState === 'running' && this.bootStartedAt === null) {
      this.bootStartedAt = Date.now();
    }
    if (newState === 'offline') {
      this.bootStartedAt = null;
    }

    const event: LifecycleEvent = { state: newState, timestamp: this.lastTransitionAt, previousState, reason };
    this.history.push(event);
    if (this.history.length > MAX_HISTORY) {
      this.history.splice(0, this.history.length - MAX_HISTORY);
    }
    this.emit(event);
  }

  private async runHooks(
    hooks: Array<(...args: never[]) => Promise<void>>,
    label: string,
    ...args: unknown[]
  ): Promise<void> {
    for (const hook of hooks) {
      try {
        await (hook as (...hookArgs: unknown[]) => Promise<void>)(...args);
      } catch (error) {
        console.error(`[Lifecycle] ${label} hook failed:`, error);
      }
    }
  }

  private async persistSnapshotSafe(): Promise<void> {
    // Persistence is a browser feature; skip the dynamic import in non-browser
    // environments (tests) so the storage engine is not initialised there.
    if (typeof window === 'undefined') return;
    try {
      const { persistSnapshot } = await import('../storage');
      await persistSnapshot();
    } catch {
      // Persistence errors during transitions must not block shutdown/suspend.
    }
  }

  private recordSession(state: LifecycleState, reason?: string): void {
    saveLifecycleSession({
      version: 1,
      savedAt: Date.now(),
      state,
      reason,
      uptimeMs: this.getUptime(),
      services: [],
    });
  }

  async boot(reason = 'System boot initiated'): Promise<void> {
    if (this.state === 'running' || this.state === 'booting') return;
    this.transition('booting', reason);
    await this.runHooks(this.bootHooks, 'boot');
    this.transition('running', 'Boot completed');
  }

  async restart(reason = 'User requested restart'): Promise<void> {
    if (this.state === 'restarting' || this.state === 'shutting_down') return;

    this.transition('restarting', reason);
    await this.persistSnapshotSafe();
    await this.runHooks(this.shutdownHooks, 'shutdown');
    this.recordSession('offline', reason);
    this.transition('offline', 'Restart hand-off');

    await this.sleep(150);

    try {
      // The boot manager owns the real restart sequence (core, storage,
      // services, applications, desktop hand-off).
      const { bootManager } = await import('./boot');
      const result = await bootManager.boot();
      if (!result.ok) {
        this.transition('recovery', `Restart failed: ${result.error ?? 'unknown error'}`);
      }
    } catch (error) {
      this.transition('recovery', `Restart failed: ${messageOf(error)}`);
    }
  }

  async shutdown(reason = 'User requested shutdown'): Promise<void> {
    if (this.state === 'shutting_down' || this.state === 'offline') return;

    this.transition('shutting_down', reason);
    await this.persistSnapshotSafe();
    await this.runHooks(this.shutdownHooks, 'shutdown');
    this.recordSession('offline', reason);
    this.transition('offline', reason);
  }

  async suspend(reason = 'System suspend'): Promise<void> {
    if (this.state !== 'running') return;

    this.transition('suspending', reason);
    await this.persistSnapshotSafe();
    await this.runHooks(this.suspendHooks, 'suspend');
    this.recordSession('suspended', reason);
    this.transition('suspended', reason);
  }

  async resume(reason = 'System resume'): Promise<void> {
    if (this.state !== 'suspended') return;

    this.transition('resuming', reason);
    const session = loadLifecycleSession();
    for (const hook of this.resumeHooks) {
      try {
        await hook(session);
      } catch (error) {
        console.error('[Lifecycle] Resume hook failed:', error);
      }
    }
    this.transition('running', reason);
  }

  async enterRecovery(reason = 'System recovery'): Promise<void> {
    if (this.state === 'shutting_down' || this.state === 'offline') return;
    this.transition('recovery', reason);
  }

  async exitRecovery(reason = 'Exit recovery'): Promise<void> {
    if (this.state !== 'recovery') return;
    await this.boot(reason);
  }

  registerBootHook(hook: () => Promise<void>): () => void {
    this.bootHooks.push(hook);
    return () => {
      const index = this.bootHooks.indexOf(hook);
      if (index >= 0) this.bootHooks.splice(index, 1);
    };
  }

  registerShutdownHook(hook: () => Promise<void>): () => void {
    this.shutdownHooks.push(hook);
    return () => {
      const index = this.shutdownHooks.indexOf(hook);
      if (index >= 0) this.shutdownHooks.splice(index, 1);
    };
  }

  registerSuspendHook(hook: () => Promise<void>): () => void {
    this.suspendHooks.push(hook);
    return () => {
      const index = this.suspendHooks.indexOf(hook);
      if (index >= 0) this.suspendHooks.splice(index, 1);
    };
  }

  registerResumeHook(hook: (session: LifecycleSession | null) => Promise<void>): () => void {
    this.resumeHooks.push(hook);
    return () => {
      const index = this.resumeHooks.indexOf(hook);
      if (index >= 0) this.resumeHooks.splice(index, 1);
    };
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

// Singleton instance
export const lifecycleManager = new LifecycleManager();
