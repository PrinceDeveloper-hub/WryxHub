//! WryxOS Memory Manager
//!
//! Tracks virtual memory allocation, WASM linear memory, and browser estimates.
//! Provides allocation limits and graceful OOM handling.

export interface MemoryStats {
  // WryxOS virtual memory (tracked allocations)
  virtualAllocated: number;
  virtualUsed: number;
  virtualLimit: number;

  // WASM linear memory
  wasmPages: number;
  wasmBytes: number;
  wasmMaxPages?: number;
  wasmMaxBytes?: number;

  // Browser-observable estimates
  jsHeapUsed?: number;
  jsHeapTotal?: number;
  jsHeapLimit?: number;

  // Per-process breakdown
  processMemory: Map<number, { bytes: number; limit: number }>;
}

export interface MemoryPressureEvent {
  level: 'normal' | 'warning' | 'critical';
  usedPercent: number;
  timestamp: number;
}

type MemoryListener = (event: MemoryPressureEvent) => void;

const DEFAULT_VIRTUAL_LIMIT = 256 * 1024 * 1024; // 256 MB
const WARNING_THRESHOLD = 0.75; // 75%
const CRITICAL_THRESHOLD = 0.9; // 90%

export class MemoryManager {
  private virtualAllocated = 0;
  private virtualUsed = 0;
  private virtualLimit = DEFAULT_VIRTUAL_LIMIT;
  private wasmMemory: WebAssembly.Memory | null = null;
  private processMemory: Map<number, { bytes: number; limit: number }> = new Map();
  private listeners: Set<MemoryListener> = new Set();
  private monitoringInterval: ReturnType<typeof setInterval> | null = null;

  setWasmMemory(memory: WebAssembly.Memory): void {
    this.wasmMemory = memory;
  }

  getWasmMemory(): WebAssembly.Memory | null {
    return this.wasmMemory;
  }

  getStats(): MemoryStats {
    const wasmPages = this.wasmMemory ? this.wasmMemory.buffer.byteLength / 65536 : 0;
    const wasmBytes = this.wasmMemory ? this.wasmMemory.buffer.byteLength : 0;
    const wasmMaxPages = this.wasmMemory ? (this.wasmMemory as any).buffer?.byteLength ? undefined : undefined : undefined;

    let jsHeapUsed: number | undefined;
    let jsHeapTotal: number | undefined;
    let jsHeapLimit: number | undefined;

    if ('memory' in performance) {
      const mem = (performance as any).memory;
      if (mem) {
        jsHeapUsed = mem.usedJSHeapSize;
        jsHeapTotal = mem.totalJSHeapSize;
        jsHeapLimit = mem.jsHeapSizeLimit;
      }
    }

    return {
      virtualAllocated: this.virtualAllocated,
      virtualUsed: this.virtualUsed,
      virtualLimit: this.virtualLimit,
      wasmPages,
      wasmBytes,
      wasmMaxPages,
      wasmMaxBytes: wasmMaxPages ? wasmMaxPages * 65536 : undefined,
      jsHeapUsed,
      jsHeapTotal,
      jsHeapLimit,
      processMemory: new Map(this.processMemory),
    };
  }

  getVirtualUsedPercent(): number {
    return this.virtualLimit > 0 ? this.virtualUsed / this.virtualLimit : 0;
  }

  getWasmUsedPercent(): number {
    const maxBytes = this.getWasmMaxBytes();
    if (!this.wasmMemory || !maxBytes) return 0;
    return this.wasmMemory.buffer.byteLength / maxBytes;
  }

  subscribe(listener: MemoryListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(event: MemoryPressureEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // Ignore listener errors
      }
    }
  }

  startMonitoring(intervalMs = 5000): void {
    if (this.monitoringInterval) return;

    this.monitoringInterval = setInterval(() => {
      this.checkPressure();
    }, intervalMs);
  }

  stopMonitoring(): void {
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
      this.monitoringInterval = null;
    }
  }

  private checkPressure(): void {
    const virtualPercent = this.getVirtualUsedPercent();
    const wasmPercent = this.getWasmUsedPercent();
    const maxPercent = Math.max(virtualPercent, wasmPercent);

    let level: MemoryPressureEvent['level'] = 'normal';
    if (maxPercent >= CRITICAL_THRESHOLD) level = 'critical';
    else if (maxPercent >= WARNING_THRESHOLD) level = 'warning';

    if (level !== 'normal') {
      this.emit({ level, usedPercent: maxPercent, timestamp: Date.now() });
    }
  }

  allocate(bytes: number, processId?: number): boolean {
    if (this.virtualUsed + bytes > this.virtualLimit) {
      return false; // Allocation would exceed limit
    }

    this.virtualAllocated += bytes;
    this.virtualUsed += bytes;

    if (processId !== undefined) {
      const current = this.processMemory.get(processId) ?? { bytes: 0, limit: 0 };
      current.bytes += bytes;
      this.processMemory.set(processId, current);
    }

    return true;
  }

  deallocate(bytes: number, processId?: number): void {
    this.virtualAllocated = Math.max(0, this.virtualAllocated - bytes);
    this.virtualUsed = Math.max(0, this.virtualUsed - bytes);

    if (processId !== undefined) {
      const current = this.processMemory.get(processId);
      if (current) {
        current.bytes = Math.max(0, current.bytes - bytes);
        if (current.bytes === 0) {
          this.processMemory.delete(processId);
        } else {
          this.processMemory.set(processId, current);
        }
      }
    }
  }

  setProcessMemoryLimit(processId: number, limit: number): void {
    const current = this.processMemory.get(processId) ?? { bytes: 0, limit: 0 };
    current.limit = limit;
    this.processMemory.set(processId, current);
  }

  getProcessMemory(processId: number): { bytes: number; limit: number } | undefined {
    return this.processMemory.get(processId);
  }

  updateProcessMemory(processId: number, bytes: number): void {
    const current = this.processMemory.get(processId) ?? { bytes: 0, limit: 0 };
    current.bytes = Math.max(0, bytes);
    this.processMemory.set(processId, current);
    this.virtualUsed = Math.max(0, this.virtualUsed - (this.processMemory.get(processId)?.bytes ?? 0) + bytes);
  }

  setVirtualLimit(limit: number): void {
    this.virtualLimit = limit;
  }

  setWasmMaxPages(pages: number): void {
    this.wasmMaxPages = pages;
  }

  private wasmMaxPages?: number;

  getWasmMaxBytes(): number | undefined {
    return this.wasmMaxPages ? this.wasmMaxPages * 65536 : undefined;
  }

  growWasmMemory(additionalPages: number): boolean {
    if (!this.wasmMemory) return false;

    try {
      const currentPages = this.wasmMemory.buffer.byteLength / 65536;
      const newPages = currentPages + additionalPages;

      if (this.wasmMaxPages && newPages > this.wasmMaxPages) {
        return false;
      }

      this.wasmMemory.grow(additionalPages);
      return true;
    } catch {
      return false;
    }
  }

  destroy(): void {
    this.stopMonitoring();
    this.listeners.clear();
    this.processMemory.clear();
    this.virtualAllocated = 0;
    this.virtualUsed = 0;
  }
}

// Singleton instance
export const memoryManager = new MemoryManager();

// Helper to format bytes
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}
