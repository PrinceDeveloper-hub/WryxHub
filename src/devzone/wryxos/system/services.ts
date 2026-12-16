//! WryxOS Service Manager
//!
//! Manages system services with dependency ordering, health checks,
//! and lifecycle integration.

export type ServiceState =
  | 'stopped'
  | 'starting'
  | 'running'
  | 'stopping'
  | 'failed'
  | 'restarting';

export interface ServiceHealth {
  healthy: boolean;
  message?: string;
  lastCheck: number;
  checks: Record<string, boolean>;
}

export interface ServiceConfig {
  name: string;
  dependencies: string[];
  start: () => Promise<void>;
  stop: () => Promise<void>;
  healthCheck?: () => Promise<ServiceHealth>;
  restartPolicy?: 'always' | 'on-failure' | 'never';
  maxRestarts?: number;
  restartDelayMs?: number;
}

export interface ServiceStatus {
  name: string;
  state: ServiceState;
  dependencies: string[];
  health: ServiceHealth | null;
  restarts: number;
  startedAt: number | null;
  error?: string;
}

type ServiceListener = (status: ServiceStatus) => void;

export class ServiceManager {
  private services: Map<string, ServiceConfig> = new Map();
  private statuses: Map<string, ServiceStatus> = new Map();
  private listeners: Set<ServiceListener> = new Set();
  private healthCheckInterval: ReturnType<typeof setInterval> | null = null;

  register(config: ServiceConfig): void {
    if (this.services.has(config.name)) {
      throw new Error(`Service ${config.name} already registered`);
    }

    // Validate dependencies exist
    for (const dep of config.dependencies) {
      if (!this.services.has(dep)) {
        throw new Error(`Service ${config.name} depends on unknown service: ${dep}`);
      }
    }

    this.services.set(config.name, config);
    this.statuses.set(config.name, {
      name: config.name,
      state: 'stopped',
      dependencies: config.dependencies,
      health: null,
      restarts: 0,
      startedAt: null,
    });
  }

  unregister(name: string): void {
    const status = this.statuses.get(name);
    if (status && status.state !== 'stopped') {
      throw new Error(`Cannot unregister running service: ${name}`);
    }
    this.services.delete(name);
    this.statuses.delete(name);
  }

  getStatus(name: string): ServiceStatus | undefined {
    return this.statuses.get(name);
  }

  getAllStatuses(): ServiceStatus[] {
    return Array.from(this.statuses.values());
  }

  isRunning(name: string): boolean {
    return this.statuses.get(name)?.state === 'running';
  }

  areAllRunning(): boolean {
    return Array.from(this.statuses.values()).every((s) => s.state === 'running');
  }

  subscribe(listener: ServiceListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(status: ServiceStatus): void {
    for (const listener of this.listeners) {
      try {
        listener(status);
      } catch {
        // Ignore
      }
    }
  }

  private updateStatus(name: string, partial: Partial<ServiceStatus>): void {
    const current = this.statuses.get(name);
    if (!current) return;

    const updated = { ...current, ...partial };
    this.statuses.set(name, updated);
    this.emit(updated);
  }

  private topologicalSort(): string[] {
    const visited = new Set<string>();
    const temp = new Set<string>();
    const result: string[] = [];

    const visit = (name: string): void => {
      if (temp.has(name)) {
        throw new Error(`Circular dependency detected involving ${name}`);
      }
      if (visited.has(name)) return;

      temp.add(name);
      const service = this.services.get(name);
      if (service) {
        for (const dep of service.dependencies) {
          visit(dep);
        }
      }
      temp.delete(name);
      visited.add(name);
      result.push(name);
    };

    for (const name of this.services.keys()) {
      if (!visited.has(name)) {
        visit(name);
      }
    }

    return result;
  }

  async startAll(): Promise<void> {
    const order = this.topologicalSort();

    for (const name of order) {
      await this.start(name);
    }
  }

  async start(name: string): Promise<void> {
    const service = this.services.get(name);
    if (!service) throw new Error(`Service ${name} not found`);

    const status = this.statuses.get(name)!;
    if (status.state === 'running' || status.state === 'starting') return;

    // Start dependencies first
    for (const dep of service.dependencies) {
      await this.start(dep);
    }

    this.updateStatus(name, { state: 'starting', error: undefined });

    try {
      await service.start();
      this.updateStatus(name, {
        state: 'running',
        startedAt: Date.now(),
        restarts: 0,
      });
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      this.updateStatus(name, { state: 'failed', error });
      throw err;
    }
  }

  async stop(name: string, force = false): Promise<void> {
    const service = this.services.get(name);
    if (!service) throw new Error(`Service ${name} not found`);

    const status = this.statuses.get(name)!;
    if (status.state === 'stopped' || status.state === 'stopping') return;

    // Check if other running services depend on this
    if (!force) {
      for (const [otherName, otherStatus] of this.statuses.entries()) {
        if (otherStatus.state === 'running' && otherStatus.dependencies.includes(name)) {
          throw new Error(`Cannot stop ${name}: required by ${otherName}`);
        }
      }
    }

    this.updateStatus(name, { state: 'stopping' });

    try {
      await service.stop();
      this.updateStatus(name, { state: 'stopped', startedAt: null });
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      this.updateStatus(name, { state: 'failed', error });
      throw err;
    }
  }

  async restart(name: string): Promise<void> {
    const status = this.statuses.get(name);
    if (!status) throw new Error(`Service ${name} not found`);

    this.updateStatus(name, { state: 'restarting' });
    await this.stop(name, true);
    await this.start(name);
  }

  async stopAll(): Promise<void> {
    // Reverse topological order
    const order = this.topologicalSort().reverse();

    for (const name of order) {
      const status = this.statuses.get(name);
      if (status?.state === 'running') {
        await this.stop(name, true);
      }
    }
  }

  async healthCheck(name: string): Promise<ServiceHealth> {
    const service = this.services.get(name);
    if (!service || !service.healthCheck) {
      return { healthy: true, lastCheck: Date.now(), checks: {}, message: 'No health check defined' };
    }

    try {
      const health = await service.healthCheck();
      this.updateStatus(name, { health });
      return health;
    } catch (err) {
      const health: ServiceHealth = {
        healthy: false,
        message: err instanceof Error ? err.message : String(err),
        lastCheck: Date.now(),
        checks: {},
      };
      this.updateStatus(name, { health });
      return health;
    }
  }

  async runHealthChecks(): Promise<Map<string, ServiceHealth>> {
    const results = new Map<string, ServiceHealth>();

    for (const name of this.services.keys()) {
      const health = await this.healthCheck(name);
      results.set(name, health);

      if (!health.healthy && this.statuses.get(name)?.state === 'running') {
        const service = this.services.get(name)!;
        if (service.restartPolicy === 'always' || service.restartPolicy === 'on-failure') {
          await this.handleUnhealthyService(name, service);
        }
      }
    }

    return results;
  }

  private async handleUnhealthyService(name: string, service: ServiceConfig): Promise<void> {
    const status = this.statuses.get(name)!;
    const maxRestarts = service.maxRestarts ?? 3;
    const delay = service.restartDelayMs ?? 5000;

    if (status.restarts >= maxRestarts) {
      this.updateStatus(name, { state: 'failed', error: 'Max restarts exceeded' });
      return;
    }

    this.updateStatus(name, { state: 'restarting', restarts: status.restarts + 1 });

    await this.sleep(delay);

    try {
      await this.stop(name, true);
      await this.start(name);
    } catch {
      // Will be caught by next health check
    }
  }

  startHealthChecks(intervalMs = 30000): void {
    if (this.healthCheckInterval) return;

    this.healthCheckInterval = setInterval(() => {
      this.runHealthChecks().catch(console.error);
    }, intervalMs);
  }

  stopHealthChecks(): void {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
      this.healthCheckInterval = null;
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  destroy(): void {
    this.stopHealthChecks();
    this.listeners.clear();
    this.services.clear();
    this.statuses.clear();
  }
}

// Singleton instance
export const serviceManager = new ServiceManager();
