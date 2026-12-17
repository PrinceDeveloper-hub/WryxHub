//! WryxOS Recovery System
//!
//! Handles system recovery, snapshot restoration, integrity verification,
//! and disaster recovery procedures.

import { snapshot, restore, createDirectory } from './fs';
import { persistSnapshot } from '../storage';
import { readStoredJson, writeStoredJson } from './store';

export interface RecoveryConfig {
  autoRecoveryEnabled: boolean;
  maxRecoveryAttempts: number;
  recoveryDelayMs: number;
  integrityCheckInterval: number;
  backupRetentionCount: number;
}

export interface RecoveryPoint {
  id: string;
  timestamp: number;
  description: string;
  snapshot: any;
  verified: boolean;
  size: number;
}

export interface IntegrityReport {
  healthy: boolean;
  checks: IntegrityCheck[];
  timestamp: number;
  duration: number;
}

export interface IntegrityCheck {
  name: string;
  passed: boolean;
  message?: string;
  severity: 'info' | 'warning' | 'critical';
}

export interface RecoveryAction {
  type: 'restore_snapshot' | 'verify_integrity' | 'repair_filesystem' | 'reset_state' | 'rebuild_index';
  timestamp: number;
  success: boolean;
  message?: string;
  error?: string;
}

const DEFAULT_CONFIG: RecoveryConfig = {
  autoRecoveryEnabled: true,
  maxRecoveryAttempts: 3,
  recoveryDelayMs: 5000,
  integrityCheckInterval: 300000, // 5 minutes
  backupRetentionCount: 10,
};

const RECOVERY_STATE_KEY = 'wryxos-recovery-state-v1';
const RECOVERY_HISTORY_LIMIT = 100;

interface PersistedRecoveryState {
  config: RecoveryConfig;
  recoveryPoints: RecoveryPoint[];
  recoveryHistory: RecoveryAction[];
}

function sanitizeRecoveryConfig(raw: Partial<RecoveryConfig> | undefined): RecoveryConfig {
  const base = { ...DEFAULT_CONFIG };
  if (!raw || typeof raw !== 'object') return base;
  const maxAttempts = Number(raw.maxRecoveryAttempts);
  const delay = Number(raw.recoveryDelayMs);
  const interval = Number(raw.integrityCheckInterval);
  const retention = Number(raw.backupRetentionCount);
  return {
    autoRecoveryEnabled: typeof raw.autoRecoveryEnabled === 'boolean' ? raw.autoRecoveryEnabled : base.autoRecoveryEnabled,
    maxRecoveryAttempts: Number.isFinite(maxAttempts) ? Math.min(10, Math.max(1, Math.floor(maxAttempts))) : base.maxRecoveryAttempts,
    recoveryDelayMs: Number.isFinite(delay) ? Math.min(60000, Math.max(0, Math.floor(delay))) : base.recoveryDelayMs,
    integrityCheckInterval: Number.isFinite(interval) ? Math.min(3600000, Math.max(10000, Math.floor(interval))) : base.integrityCheckInterval,
    backupRetentionCount: Number.isFinite(retention) ? Math.min(50, Math.max(1, Math.floor(retention))) : base.backupRetentionCount,
  };
}

function isRecoveryPoint(value: unknown): value is RecoveryPoint {
  if (!value || typeof value !== 'object') return false;
  const point = value as RecoveryPoint;
  return (
    typeof point.id === 'string' &&
    typeof point.timestamp === 'number' &&
    typeof point.description === 'string' &&
    typeof point.size === 'number' &&
    Boolean(point.snapshot && typeof point.snapshot === 'object')
  );
}

function loadPersistedRecovery(): PersistedRecoveryState {
  const stored = readStoredJson<Partial<PersistedRecoveryState> | null>(RECOVERY_STATE_KEY, null);
  const loadedConfig = sanitizeRecoveryConfig(stored?.config);
  const loadedPoints = Array.isArray(stored?.recoveryPoints)
    ? stored!.recoveryPoints.filter(isRecoveryPoint).slice(-loadedConfig.backupRetentionCount)
    : [];
  const loadedHistory = Array.isArray(stored?.recoveryHistory)
    ? stored!.recoveryHistory.filter(
        (a): a is RecoveryAction =>
          Boolean(a && typeof a === 'object' && typeof (a as RecoveryAction).type === 'string' && typeof (a as RecoveryAction).timestamp === 'number'),
      ).slice(-RECOVERY_HISTORY_LIMIT)
    : [];
  return { config: loadedConfig, recoveryPoints: loadedPoints, recoveryHistory: loadedHistory };
}

const persisted = loadPersistedRecovery();
let config: RecoveryConfig = persisted.config;
const recoveryPoints: RecoveryPoint[] = persisted.recoveryPoints;
const recoveryHistory: RecoveryAction[] = persisted.recoveryHistory;
let integrityCheckTimer: ReturnType<typeof setInterval> | null = null;
let recoveryInProgress = false;

function persistRecoveryState(): void {
  writeStoredJson(RECOVERY_STATE_KEY, {
    config,
    recoveryPoints: recoveryPoints.slice(-config.backupRetentionCount),
    recoveryHistory: recoveryHistory.slice(-RECOVERY_HISTORY_LIMIT),
  } satisfies PersistedRecoveryState);
}

export function configureRecovery(customConfig: Partial<RecoveryConfig>): void {
  config = sanitizeRecoveryConfig({ ...config, ...customConfig });
  persistRecoveryState();
}

export function getRecoveryConfig(): RecoveryConfig {
  return { ...config };
}

export async function createRecoveryPoint(description = 'Manual recovery point'): Promise<RecoveryPoint> {
  try {
    const snap = await snapshot();

    const point: RecoveryPoint = {
      id: `rp-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      timestamp: Date.now(),
      description,
      snapshot: snap,
      verified: false,
      size: JSON.stringify(snap).length,
    };

    // Verify the snapshot
    point.verified = await verifySnapshotIntegrity(snap);

    recoveryPoints.push(point);

    // Trim old recovery points
    if (recoveryPoints.length > config.backupRetentionCount) {
      recoveryPoints.splice(0, recoveryPoints.length - config.backupRetentionCount);
    }
    persistRecoveryState();

    return point;
  } catch (error) {
    throw new Error(`Failed to create recovery point: ${error}`);
  }
}

export function getRecoveryPoints(): RecoveryPoint[] {
  return [...recoveryPoints].sort((a, b) => b.timestamp - a.timestamp);
}

export function getLatestRecoveryPoint(): RecoveryPoint | undefined {
  return recoveryPoints[recoveryPoints.length - 1];
}

export async function restoreRecoveryPoint(pointId: string): Promise<void> {
  const point = recoveryPoints.find((p) => p.id === pointId);
  if (!point) {
    throw new Error(`Recovery point ${pointId} not found`);
  }

  return restoreFromSnapshot(point);
}

export async function restoreFromSnapshot(point: RecoveryPoint): Promise<void> {
  recordAction({
    type: 'restore_snapshot',
    timestamp: Date.now(),
    success: false,
    message: `Restoring from ${point.description}`,
  });

  try {
    recoveryInProgress = true;

    const snapshotJson = JSON.stringify({
      version: point.snapshot.version,
      cwd: point.snapshot.cwd,
      entries: point.snapshot.entries,
      files: point.snapshot.files,
      links: point.snapshot.links,
      history: point.snapshot.history,
    });

    await restore(snapshotJson);
    await persistSnapshot();

    recordAction({
      type: 'restore_snapshot',
      timestamp: Date.now(),
      success: true,
      message: `Successfully restored from ${point.description}`,
    });

    recoveryInProgress = false;
    persistRecoveryState();
  } catch (error) {
    recoveryInProgress = false;
    recordAction({
      type: 'restore_snapshot',
      timestamp: Date.now(),
      success: false,
      message: `Failed to restore from ${point.description}`,
      error: String(error),
    });
    throw error;
  }
}

export async function verifyIntegrity(): Promise<IntegrityReport> {
  const startTime = Date.now();
  const checks: IntegrityCheck[] = [];

  // Check 1: Filesystem structure
  try {
    const snap = await snapshot();

    if (snap.version && snap.cwd && Array.isArray(snap.entries)) {
      checks.push({
        name: 'Filesystem structure',
        passed: true,
        severity: 'info',
      });
    } else {
      checks.push({
        name: 'Filesystem structure',
        passed: false,
        message: 'Invalid snapshot structure',
        severity: 'critical',
      });
    }
  } catch (error) {
    checks.push({
      name: 'Filesystem structure',
      passed: false,
      message: `Snapshot read failed: ${error}`,
      severity: 'critical',
    });
  }

  // Check 2: Storage backend
  try {
    const { getStatus } = await import('../storage');
    const status = await getStatus();
    checks.push({
      name: 'Storage backend',
      passed: status.available,
      message: status.available ? undefined : 'Storage backend unavailable',
      severity: status.available ? 'info' : 'critical',
    });
  } catch (error) {
    checks.push({
      name: 'Storage backend',
      passed: false,
      message: `Storage check failed: ${error}`,
      severity: 'critical',
    });
  }

  // Check 3: WASM core
  try {
    const { coreReady } = await import('../lib/wryxosCore');
    const ready = coreReady();
    checks.push({
      name: 'WASM core',
      passed: ready,
      message: ready ? undefined : 'KERNEXT WASM core not loaded',
      severity: ready ? 'info' : 'warning',
    });
  } catch (error) {
    checks.push({
      name: 'WASM core',
      passed: false,
      message: `WASM check failed: ${error}`,
      severity: 'warning',
    });
  }

  // Check 4: Process manager
  try {
    const { processManager } = await import('./process');
    const stats = processManager.getStats();
    checks.push({
      name: 'Process manager',
      passed: stats.total < 240,
      message: stats.total >= 240 ? `High process count: ${stats.total}` : undefined,
      severity: stats.total >= 240 ? 'warning' : 'info',
    });
  } catch (error) {
    checks.push({
      name: 'Process manager',
      passed: false,
      message: `Process check failed: ${error}`,
      severity: 'warning',
    });
  }

  // Check 5: Memory
  try {
    const { memoryManager } = await import('./memory');
    const stats = memoryManager.getStats();
    const usedPercent = stats.virtualLimit > 0 ? stats.virtualUsed / stats.virtualLimit : 0;
    checks.push({
      name: 'Memory usage',
      passed: usedPercent < 0.9,
      message: usedPercent >= 0.9 ? `Memory critical: ${(usedPercent * 100).toFixed(1)}%` : undefined,
      severity: usedPercent >= 0.9 ? 'critical' : 'info',
    });
  } catch (error) {
    checks.push({
      name: 'Memory usage',
      passed: false,
      message: `Memory check failed: ${error}`,
      severity: 'warning',
    });
  }

  const healthy = checks.every((c) => c.passed || c.severity === 'info');

  const report: IntegrityReport = {
    healthy,
    checks,
    timestamp: Date.now(),
    duration: Date.now() - startTime,
  };

  recordAction({
    type: 'verify_integrity',
    timestamp: Date.now(),
    success: healthy,
    message: healthy ? 'All integrity checks passed' : `${checks.filter((c) => !c.passed).length} checks failed`,
  });

  return report;
}

async function verifySnapshotIntegrity(snapshot: any): Promise<boolean> {
  try {
    // Basic structure validation
    if (!snapshot || !snapshot.version || !snapshot.cwd || !Array.isArray(snapshot.entries) || !Array.isArray(snapshot.files)) {
      return false;
    }

    // Check for required directories and that every file's parent entry exists.
    const paths = new Set(snapshot.entries.map((e: any) => e && e.path));
    const requiredDirs = ['/home/wryx', '/home/wryx/projects'];
    for (const dir of requiredDirs) {
      if (!paths.has(dir)) {
        return false;
      }
    }

    for (const file of snapshot.files) {
      if (!file || typeof file.path !== 'string') return false;
      const parent = file.path.includes('/') ? file.path.slice(0, file.path.lastIndexOf('/')) || '/' : '/';
      if (parent !== '/' && !paths.has(parent)) return false;
    }

    return true;
  } catch {
    return false;
  }
}

export async function repairFilesystem(): Promise<void> {
  recordAction({
    type: 'repair_filesystem',
    timestamp: Date.now(),
    success: false,
    message: 'Attempting filesystem repair',
  });

  try {
    // Create a fresh snapshot from current state
    const snap = await snapshot();

    // Ensure root directories exist
    const requiredDirs = [
      '/home/wryx',
      '/home/wryx/projects',
      '/home/wryx/Desktop',
      '/home/wryx/Documents',
      '/home/wryx/Downloads',
    ];

    for (const dir of requiredDirs) {
      if (!snap.entries.some((e: any) => e.path === dir)) {
        // Add missing directory via filesystem API
        await createDirectory(dir);
      }
    }

    // Re-persist
    await persistSnapshot();

    recordAction({
      type: 'repair_filesystem',
      timestamp: Date.now(),
      success: true,
      message: 'Filesystem repair completed',
    });
  } catch (error) {
    recordAction({
      type: 'repair_filesystem',
      timestamp: Date.now(),
      success: false,
      message: 'Filesystem repair failed',
      error: String(error),
    });
    throw error;
  }
}

export async function resetState(): Promise<void> {
  recordAction({
    type: 'reset_state',
    timestamp: Date.now(),
    success: false,
    message: 'Resetting system state',
  });

  try {
    const { lifecycleManager } = await import('./lifecycle');
    await lifecycleManager.shutdown('State reset');

    // Clear in-memory state would happen on next boot
    recordAction({
      type: 'reset_state',
      timestamp: Date.now(),
      success: true,
      message: 'State reset scheduled (requires reboot)',
    });
  } catch (error) {
    recordAction({
      type: 'reset_state',
      timestamp: Date.now(),
      success: false,
      message: 'State reset failed',
      error: String(error),
    });
    throw error;
  }
}

export function startIntegrityChecks(): void {
  if (integrityCheckTimer) return;

  integrityCheckTimer = setInterval(async () => {
    try {
      await verifyIntegrity();
    } catch (error) {
      console.error('[Recovery] Integrity check failed:', error);
    }
  }, config.integrityCheckInterval);

  console.log('[Recovery] Integrity checks started');
}

export function stopIntegrityChecks(): void {
  if (integrityCheckTimer) {
    clearInterval(integrityCheckTimer);
    integrityCheckTimer = null;
  }
  console.log('[Recovery] Integrity checks stopped');
}

export function getRecoveryHistory(): RecoveryAction[] {
  return [...recoveryHistory].sort((a, b) => b.timestamp - a.timestamp);
}

export function recordAction(action: RecoveryAction): void {
  recoveryHistory.push(action);
  // Keep last 100 actions
  if (recoveryHistory.length > RECOVERY_HISTORY_LIMIT) {
    recoveryHistory.shift();
  }
  persistRecoveryState();
}

export function isRecoveryInProgress(): boolean {
  return recoveryInProgress;
}

export async function attemptAutoRecovery(): Promise<boolean> {
  if (!config.autoRecoveryEnabled || recoveryInProgress) return false;

  console.log('[Recovery] Attempting auto-recovery...');

  for (let attempt = 1; attempt <= config.maxRecoveryAttempts; attempt++) {
    try {
      const report = await verifyIntegrity();
      if (report.healthy) {
        console.log('[Recovery] System healthy, no recovery needed');
        return true;
      }

      console.log(`[Recovery] Attempt ${attempt}/${config.maxRecoveryAttempts}: Issues detected, attempting repair...`);

      await repairFilesystem();

      // Verify after repair
      const postRepair = await verifyIntegrity();
      if (postRepair.healthy) {
        console.log('[Recovery] Auto-recovery successful');
        return true;
      }

      await new Promise((resolve) => setTimeout(resolve, config.recoveryDelayMs));
    } catch (error) {
      console.error(`[Recovery] Attempt ${attempt} failed:`, error);
    }
  }

  console.error('[Recovery] Auto-recovery failed after all attempts');
  return false;
}

export async function exportRecoveryData(): Promise<string> {
  return JSON.stringify({
    config,
    recoveryPoints,
    recoveryHistory,
    exportedAt: Date.now(),
  }, null, 2);
}

export async function importRecoveryData(json: string): Promise<void> {
  const data = JSON.parse(json);
  if (!data || typeof data !== 'object') throw new Error('Invalid recovery data');
  if (data.config) config = sanitizeRecoveryConfig({ ...config, ...data.config });
  if (Array.isArray(data.recoveryPoints)) {
    for (const point of data.recoveryPoints) {
      if (isRecoveryPoint(point) && !recoveryPoints.some((p) => p.id === point.id)) {
        recoveryPoints.push(point);
      }
    }
    if (recoveryPoints.length > config.backupRetentionCount) {
      recoveryPoints.splice(0, recoveryPoints.length - config.backupRetentionCount);
    }
  }
  if (Array.isArray(data.recoveryHistory)) {
    for (const action of data.recoveryHistory) {
      if (action && typeof action === 'object' && typeof action.type === 'string' && typeof action.timestamp === 'number') {
        recoveryHistory.push(action);
      }
    }
    if (recoveryHistory.length > RECOVERY_HISTORY_LIMIT) {
      recoveryHistory.splice(0, recoveryHistory.length - RECOVERY_HISTORY_LIMIT);
    }
  }
  persistRecoveryState();
}