//! WryxOS Process Manager
//!
//! Virtual process management with PID allocation, state tracking,
//! Web Worker integration, and resource accounting.

export type ProcessState =
  | 'created'
  | 'queued'
  | 'starting'
  | 'running'
  | 'waiting'
  | 'sleeping'
  | 'suspended'
  | 'completed'
  | 'failed'
  | 'terminated';

export type ProcessType = 'application' | 'worker' | 'service' | 'shell' | 'system';

export interface ProcessInfo {
  pid: number;
  ppid: number | null;
  name: string;
  command: string;
  type: ProcessType;
  state: ProcessState;
  priority: number;
  createdAt: number;
  startedAt: number | null;
  cpuTimeMs: number;
  memoryBytes: number;
  memoryLimitBytes: number;
  worker?: Worker;
  abortController?: AbortController;
  exitCode?: number;
  error?: string;
}

export interface ProcessStats {
  total: number;
  running: number;
  sleeping: number;
  stopped: number;
  zombie: number;
  totalCpuTimeMs: number;
  totalMemoryBytes: number;
}

const MAX_PROCESSES = 256;
const DEFAULT_MEMORY_LIMIT = 64 * 1024 * 1024; // 64 MB
let nextPid = 1000;

type ProcessListener = (event: ProcessEvent) => void;

export interface ProcessEvent {
  type: 'created' | 'started' | 'state_changed' | 'exited' | 'killed';
  pid: number;
  timestamp: number;
  info?: Partial<ProcessInfo>;
}

export class ProcessManager {
  private processes: Map<number, ProcessInfo> = new Map();
  private listeners: Set<ProcessListener> = new Set();
  private cpuAccountingInterval: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.startCpuAccounting();
  }

  private startCpuAccounting(): void {
    this.cpuAccountingInterval = setInterval(() => {
      for (const process of this.processes.values()) {
        if (process.state === 'running' && process.startedAt) {
          // Simulate CPU time increment (in a real system, this would be measured)
          process.cpuTimeMs += Math.random() * 10;
        }
      }
    }, 1000);
  }

  getProcess(pid: number): ProcessInfo | undefined {
    return this.processes.get(pid);
  }

  getAllProcesses(): ProcessInfo[] {
    return Array.from(this.processes.values());
  }

  getProcessesByType(type: ProcessType): ProcessInfo[] {
    return Array.from(this.processes.values()).filter((p) => p.type === type);
  }

  getProcessesByState(state: ProcessState): ProcessInfo[] {
    return Array.from(this.processes.values()).filter((p) => p.state === state);
  }

  getStats(): ProcessStats {
    const processes = Array.from(this.processes.values());
    return {
      total: processes.length,
      running: processes.filter((p) => p.state === 'running').length,
      sleeping: processes.filter((p) => p.state === 'sleeping' || p.state === 'waiting').length,
      stopped: processes.filter((p) => p.state === 'suspended').length,
      zombie: processes.filter((p) => p.state === 'terminated' || p.state === 'completed').length,
      totalCpuTimeMs: processes.reduce((sum, p) => sum + p.cpuTimeMs, 0),
      totalMemoryBytes: processes.reduce((sum, p) => sum + p.memoryBytes, 0),
    };
  }

  subscribe(listener: ProcessListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(event: ProcessEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // Ignore listener errors
      }
    }
  }

  private allocatePid(): number {
    let pid = nextPid++;
    while (this.processes.has(pid) && nextPid < MAX_PROCESSES + 1000) {
      pid = nextPid++;
    }
    if (this.processes.has(pid)) {
      // Wrap around and find free PID
      for (let i = 1000; i < MAX_PROCESSES + 1000; i++) {
        if (!this.processes.has(i)) return i;
      }
      throw new Error('PID space exhausted');
    }
    return pid;
  }

  async createProcess(params: {
    name: string;
    command: string;
    type: ProcessType;
    ppid?: number;
    priority?: number;
    memoryLimit?: number;
  }): Promise<ProcessInfo> {
    const pid = this.allocatePid();
    const now = Date.now();

    const process: ProcessInfo = {
      pid,
      ppid: params.ppid ?? null,
      name: params.name,
      command: params.command,
      type: params.type,
      state: 'created',
      priority: params.priority ?? 0,
      createdAt: now,
      startedAt: null,
      cpuTimeMs: 0,
      memoryBytes: 0,
      memoryLimitBytes: params.memoryLimit ?? DEFAULT_MEMORY_LIMIT,
    };

    this.processes.set(pid, process);
    this.emit({ type: 'created', pid, timestamp: now, info: process });
    return process;
  }

  async startProcess(pid: number, workerFactory?: () => Worker): Promise<void> {
    const process = this.processes.get(pid);
    if (!process) throw new Error(`Process ${pid} not found`);
    if (process.state !== 'created' && process.state !== 'queued') {
      throw new Error(`Process ${pid} cannot be started from state ${process.state}`);
    }

    process.state = 'starting';
    this.emit({ type: 'state_changed', pid, timestamp: Date.now(), info: { state: 'starting' } });

    try {
      if (workerFactory) {
        process.worker = workerFactory();
        process.abortController = new AbortController();
      }

      process.state = 'running';
      process.startedAt = Date.now();
      this.emit({ type: 'started', pid, timestamp: Date.now(), info: { state: 'running', startedAt: process.startedAt } });
    } catch (err) {
      process.state = 'failed';
      process.error = err instanceof Error ? err.message : String(err);
      this.emit({ type: 'state_changed', pid, timestamp: Date.now(), info: { state: 'failed', error: process.error } });
      throw err;
    }
  }

  async terminateProcess(pid: number, exitCode = 0): Promise<void> {
    const process = this.processes.get(pid);
    if (!process) throw new Error(`Process ${pid} not found`);

    if (process.worker) {
      process.worker.terminate();
      process.worker = undefined;
    }
    if (process.abortController) {
      process.abortController.abort();
    }

    process.state = 'terminated';
    process.exitCode = exitCode;
    this.emit({ type: 'killed', pid, timestamp: Date.now(), info: { state: 'terminated', exitCode } });
  }

  suspendProcess(pid: number): void {
    const process = this.processes.get(pid);
    if (!process) throw new Error(`Process ${pid} not found`);
    if (process.state !== 'running') return;

    process.state = 'suspended';
    this.emit({ type: 'state_changed', pid, timestamp: Date.now(), info: { state: 'suspended' } });
  }

  resumeProcess(pid: number): void {
    const process = this.processes.get(pid);
    if (!process) throw new Error(`Process ${pid} not found`);
    if (process.state !== 'suspended') return;

    process.state = 'running';
    this.emit({ type: 'state_changed', pid, timestamp: Date.now(), info: { state: 'running' } });
  }

  updateProcessMemory(pid: number, bytes: number): void {
    const process = this.processes.get(pid);
    if (!process) return;

    process.memoryBytes = Math.max(0, bytes);
    if (process.memoryBytes > process.memoryLimitBytes) {
      // Memory limit exceeded - could trigger OOM handling
      console.warn(`Process ${pid} (${process.name}) exceeded memory limit`);
    }
  }

  updateProcessCpu(pid: number, cpuTimeMs: number): void {
    const process = this.processes.get(pid);
    if (!process) return;
    process.cpuTimeMs += cpuTimeMs;
  }

  cleanupZombies(): number {
    let cleaned = 0;
    for (const [pid, process] of this.processes.entries()) {
      if (process.state === 'terminated' || process.state === 'completed' || process.state === 'failed') {
        // Keep zombies for a short time for inspection, then clean
        const age = Date.now() - (process.startedAt ?? process.createdAt);
        if (age > 30000) { // 30 seconds
          this.processes.delete(pid);
          cleaned++;
        }
      }
    }
    return cleaned;
  }

  killAll(): void {
    for (const [_pid, process] of this.processes.entries()) {
      if (process.worker) {
        process.worker.terminate();
      }
      if (process.abortController) {
        process.abortController.abort();
      }
      process.state = 'terminated';
      process.exitCode = 137; // SIGKILL
    }
    this.emit({ type: 'killed', pid: 0, timestamp: Date.now(), info: { state: 'terminated' } });
  }

  destroy(): void {
    if (this.cpuAccountingInterval) {
      clearInterval(this.cpuAccountingInterval);
      this.cpuAccountingInterval = null;
    }
    this.killAll();
    this.processes.clear();
    this.listeners.clear();
  }
}

// Singleton instance
export const processManager = new ProcessManager();

// Helper to create a Web Worker process
export async function spawnWorker(
  name: string,
  scriptUrl: string,
  options?: { ppid?: number; priority?: number; memoryLimit?: number }
): Promise<{ pid: number; worker: Worker }> {
  const process = await processManager.createProcess({
    name,
    command: scriptUrl,
    type: 'worker',
    ppid: options?.ppid,
    priority: options?.priority,
    memoryLimit: options?.memoryLimit,
  });

  const worker = new Worker(scriptUrl, { type: 'module' });

  worker.onmessage = (event) => {
    // Handle worker messages
    if (event.data?.type === 'memory') {
      processManager.updateProcessMemory(process.pid, event.data.bytes);
    }
  };

  worker.onerror = () => {
    processManager.terminateProcess(process.pid, 1);
  };

  await processManager.startProcess(process.pid, () => worker);

  return { pid: process.pid, worker };
}
