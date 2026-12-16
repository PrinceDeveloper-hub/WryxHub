//! WryxOS Resource Monitor
//!
//! Aggregates system metrics from process manager, memory manager,
//! storage engine, and telemetry. Event-driven updates.

import { processManager, ProcessStats } from './process';
import { memoryManager, MemoryStats } from './memory';
import { getStatus, StorageStatus } from '../storage';

export interface SystemMetrics {
  timestamp: number;
  processes: ProcessStats;
  memory: MemoryStats;
  storage: StorageStatus | null;
  cpu: {
    total: number;
    cores: number[];
    loadAverage: [number, number, number];
  };
  network: {
    rxBytes: number;
    txBytes: number;
    rxPackets: number;
    txPackets: number;
  };
  uptime: number;
}

export interface ResourceAlert {
  type: 'cpu' | 'memory' | 'storage' | 'process';
  severity: 'info' | 'warning' | 'critical';
  message: string;
  timestamp: number;
  metadata?: Record<string, unknown>;
}

type MetricsListener = (metrics: SystemMetrics) => void;
type AlertListener = (alert: ResourceAlert) => void;

const BOOT_TIME = Date.now();

export class ResourceMonitor {
  private metricsListeners: Set<MetricsListener> = new Set();
  private alertListeners: Set<AlertListener> = new Set();
  private monitoringInterval: ReturnType<typeof setInterval> | null = null;
  private networkCounters = { rxBytes: 0, txBytes: 0, rxPackets: 0, txPackets: 0 };

  subscribeMetrics(listener: MetricsListener): () => void {
    this.metricsListeners.add(listener);
    return () => this.metricsListeners.delete(listener);
  }

  subscribeAlerts(listener: AlertListener): () => void {
    this.alertListeners.add(listener);
    return () => this.alertListeners.delete(listener);
  }

  private emitMetrics(metrics: SystemMetrics): void {
    for (const listener of this.metricsListeners) {
      try {
        listener(metrics);
      } catch {
        // Ignore
      }
    }
  }

  private emitAlert(alert: ResourceAlert): void {
    for (const listener of this.alertListeners) {
      try {
        listener(alert);
      } catch {
        // Ignore
      }
    }
  }

  startMonitoring(intervalMs = 2000): void {
    if (this.monitoringInterval) return;

    // Subscribe to memory pressure
    memoryManager.subscribe((event) => {
      this.emitAlert({
        type: 'memory',
        severity: event.level === 'critical' ? 'critical' : 'warning',
        message: `Memory pressure: ${(event.usedPercent * 100).toFixed(1)}% used`,
        timestamp: event.timestamp,
        metadata: { level: event.level, usedPercent: event.usedPercent },
      });
    });

    memoryManager.startMonitoring();

    this.monitoringInterval = setInterval(async () => {
      await this.collectAndEmit();
    }, intervalMs);

    // Initial collection
    this.collectAndEmit();
  }

  stopMonitoring(): void {
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
      this.monitoringInterval = null;
    }
    memoryManager.stopMonitoring();
  }

  private async collectAndEmit(): Promise<void> {
    const [
      processStats,
      memoryStats,
      storageStatus,
    ] = await Promise.all([
      Promise.resolve(processManager.getStats()),
      Promise.resolve(memoryManager.getStats()),
      getStatus().catch(() => null),
    ]);

    const cpuMetrics = this.collectCpuMetrics();
    const uptime = Date.now() - BOOT_TIME;

    const metrics: SystemMetrics = {
      timestamp: Date.now(),
      processes: processStats,
      memory: memoryStats,
      storage: storageStatus,
      cpu: cpuMetrics,
      network: { ...this.networkCounters },
      uptime,
    };

    this.checkThresholds(metrics);
    this.emitMetrics(metrics);
  }

  private collectCpuMetrics(): SystemMetrics['cpu'] {
    // In a browser, we can't get real CPU metrics
    // Simulate based on process load
    const processes = processManager.getAllProcesses();
    const runningCount = processes.filter((p) => p.state === 'running').length;
    const baseLoad = Math.min(90, 10 + runningCount * 5 + Math.random() * 15);

    return {
      total: baseLoad,
      cores: Array(4).fill(0).map(() => Math.max(5, Math.min(95, baseLoad + (Math.random() - 0.5) * 20))),
      loadAverage: [
        baseLoad / 100,
        baseLoad / 100 * 0.9,
        baseLoad / 100 * 0.8,
      ],
    };
  }

  private checkThresholds(metrics: SystemMetrics): void {
    // CPU threshold
    if (metrics.cpu.total > 85) {
      this.emitAlert({
        type: 'cpu',
        severity: metrics.cpu.total > 95 ? 'critical' : 'warning',
        message: `High CPU usage: ${metrics.cpu.total.toFixed(1)}%`,
        timestamp: metrics.timestamp,
        metadata: { usage: metrics.cpu.total },
      });
    }

    // Memory threshold
    const memPercent = metrics.memory.virtualUsed / metrics.memory.virtualLimit;
    if (memPercent > 0.85) {
      this.emitAlert({
        type: 'memory',
        severity: memPercent > 0.95 ? 'critical' : 'warning',
        message: `High memory usage: ${(memPercent * 100).toFixed(1)}%`,
        timestamp: metrics.timestamp,
        metadata: { usedPercent: memPercent },
      });
    }

    // Storage threshold
    if (metrics.storage?.quota && metrics.storage.usage) {
      const storagePercent = metrics.storage.usage / metrics.storage.quota;
      if (storagePercent > 0.85) {
        this.emitAlert({
          type: 'storage',
          severity: storagePercent > 0.95 ? 'critical' : 'warning',
          message: `Low storage space: ${(storagePercent * 100).toFixed(1)}% used`,
          timestamp: metrics.timestamp,
          metadata: { usedPercent: storagePercent },
        });
      }
    }

    // Process count threshold
    if (metrics.processes.total > 200) {
      this.emitAlert({
        type: 'process',
        severity: metrics.processes.total > 240 ? 'critical' : 'warning',
        message: `High process count: ${metrics.processes.total}`,
        timestamp: metrics.timestamp,
        metadata: { count: metrics.processes.total },
      });
    }
  }

  recordNetworkActivity(rxBytes: number, txBytes: number, packets = 1): void {
    this.networkCounters.rxBytes += rxBytes;
    this.networkCounters.txBytes += txBytes;
    this.networkCounters.rxPackets += packets;
    this.networkCounters.txPackets += packets;
  }

  getUptime(): number {
    return Date.now() - BOOT_TIME;
  }

  formatUptime(ms: number): string {
    const seconds = Math.floor(ms / 1000);
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;

    if (days > 0) return `${days}d ${hours}h ${minutes}m`;
    if (hours > 0) return `${hours}h ${minutes}m ${secs}s`;
    if (minutes > 0) return `${minutes}m ${secs}s`;
    return `${secs}s`;
  }

  destroy(): void {
    this.stopMonitoring();
    this.metricsListeners.clear();
    this.alertListeners.clear();
  }
}

// Singleton instance
export const resourceMonitor = new ResourceMonitor();
