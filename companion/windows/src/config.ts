//! WryxOS Windows Companion Configuration
//!
//! Loads and validates companion configuration from file and environment.

import { CompanionConfig, ApprovedApplication } from './types';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

const DEFAULT_CONFIG: CompanionConfig = {
  port: 9443,
  host: '127.0.0.1',
  allowedOrigins: [
    'http://localhost:3000',
    'http://localhost:5173',
    'http://127.0.0.1:3000',
    'http://127.0.0.1:5173',
    'http://localhost:4173',
    'https://wryxhub.dev',
    'https://*.wryxhub.dev',
  ],
  pairingTokenExpiryMs: 5 * 60 * 1000,
  maxPairingAttempts: 3,
  approvedAppsPath: path.join(os.homedir(), '.wryxos', 'approved-apps.json'),
  logLevel: 'info',
  wslEnabled: true,
  maxPtySessions: 8,
  transferChunkSizeBytes: 2 * 1024 * 1024,
  maxConcurrentTransfers: 6,
  maxTransferBytes: 4 * 1024 * 1024 * 1024,
  sessionTtlMs: 24 * 60 * 60 * 1000,
  allowRemote: false,
  requirePairingCode: false,
};

let configCache: CompanionConfig | null = null;
let approvedAppsCache: ApprovedApplication[] | null = null;

export function getConfig(): CompanionConfig {
  if (configCache) return configCache;

  const configPath = path.join(os.homedir(), '.wryxos', 'companion-config.json');
  let config = { ...DEFAULT_CONFIG };

  try {
    if (fs.existsSync(configPath)) {
      const fileConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
      config = { ...config, ...fileConfig };
    }
  } catch (error) {
    console.warn('Failed to load companion config, using defaults:', error);
  }

  // Environment variable overrides
  if (process.env.WRYXOS_COMPANION_PORT) {
    config.port = parseInt(process.env.WRYXOS_COMPANION_PORT, 10);
  }
  if (process.env.WRYXOS_COMPANION_HOST) {
    config.host = process.env.WRYXOS_COMPANION_HOST;
  }
  if (process.env.WRYXOS_COMPANION_LOG_LEVEL) {
    config.logLevel = process.env.WRYXOS_COMPANION_LOG_LEVEL as any;
  }
  if (process.env.WRYXOS_COMPANION_TLS_CERT) {
    config.tlsCertPath = process.env.WRYXOS_COMPANION_TLS_CERT;
  }
  if (process.env.WRYXOS_COMPANION_TLS_KEY) {
    config.tlsKeyPath = process.env.WRYXOS_COMPANION_TLS_KEY;
  }
  if (process.env.WRYXOS_COMPANION_WSL) {
    config.wslEnabled = !['0', 'false', 'off', 'no'].includes(
      process.env.WRYXOS_COMPANION_WSL.toLowerCase(),
    );
  }
  if (process.env.WRYXOS_COMPANION_MAX_PTY) {
    const parsed = parseInt(process.env.WRYXOS_COMPANION_MAX_PTY, 10);
    if (Number.isFinite(parsed) && parsed > 0) config.maxPtySessions = Math.min(32, parsed);
  }
  if (process.env.WRYXOS_COMPANION_CHUNK_BYTES) {
    const parsed = parseInt(process.env.WRYXOS_COMPANION_CHUNK_BYTES, 10);
    if (Number.isFinite(parsed) && parsed >= 64 * 1024 && parsed <= 16 * 1024 * 1024) {
      config.transferChunkSizeBytes = parsed;
    }
  }
  if (process.env.WRYXOS_COMPANION_MAX_TRANSFERS) {
    const parsed = parseInt(process.env.WRYXOS_COMPANION_MAX_TRANSFERS, 10);
    if (Number.isFinite(parsed) && parsed > 0) config.maxConcurrentTransfers = Math.min(32, parsed);
  }
  if (process.env.WRYXOS_COMPANION_SESSION_TTL_MS) {
    const parsed = parseInt(process.env.WRYXOS_COMPANION_SESSION_TTL_MS, 10);
    if (Number.isFinite(parsed) && parsed >= 60_000) config.sessionTtlMs = parsed;
  }
  if (process.env.WRYXOS_COMPANION_ALLOW_REMOTE) {
    config.allowRemote = ['1', 'true', 'yes'].includes(process.env.WRYXOS_COMPANION_ALLOW_REMOTE.toLowerCase());
  }
  if (process.env.WRYXOS_COMPANION_REQUIRE_PAIRING_CODE) {
    config.requirePairingCode = ['1', 'true', 'yes'].includes(
      process.env.WRYXOS_COMPANION_REQUIRE_PAIRING_CODE.toLowerCase(),
    );
  }

  // Production hardening: only loopback is accepted by default. Remote binding
  // requires explicit allowRemote AND TLS; otherwise force loopback.
  const loopbackHosts = new Set(['127.0.0.1', 'localhost', '::1']);
  if (!loopbackHosts.has(String(config.host).toLowerCase())) {
    const hasTls = Boolean(config.tlsCertPath && config.tlsKeyPath);
    if (!(config.allowRemote === true && hasTls)) {
      console.warn(
        `[Security] Refusing non-loopback bind host "${config.host}" without allowRemote + TLS; using 127.0.0.1`,
      );
      config.host = '127.0.0.1';
    }
  }

  configCache = config;
  return config;
}

export function resetConfig(): void {
  const configPath = path.join(os.homedir(), '.wryxos', 'companion-config.json');
  try {
    if (fs.existsSync(configPath)) fs.unlinkSync(configPath);
  } catch (error) {
    console.warn('Failed to remove companion config:', error);
  }
  configCache = null;
}

export function saveConfig(config: Partial<CompanionConfig>): void {
  const configPath = path.join(os.homedir(), '.wryxos', 'companion-config.json');
  const dir = path.dirname(configPath);

  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const current = getConfig();
  const updated = { ...current, ...config };
  fs.writeFileSync(configPath, JSON.stringify(updated, null, 2));
  configCache = updated;
}

export function getApprovedApps(): ApprovedApplication[] {
  if (approvedAppsCache) return approvedAppsCache;

  const config = getConfig();
  const appsPath = config.approvedAppsPath;

  try {
    if (fs.existsSync(appsPath)) {
      const data = JSON.parse(fs.readFileSync(appsPath, 'utf-8'));
      approvedAppsCache = data.applications || [];
    } else {
      // Create default approved apps
      approvedAppsCache = getDefaultApprovedApps();
      saveApprovedApps(approvedAppsCache);
    }
  } catch (error) {
    console.warn('Failed to load approved apps, using defaults:', error);
    approvedAppsCache = getDefaultApprovedApps();
  }

  return (approvedAppsCache ??= getDefaultApprovedApps());
}

export function saveApprovedApps(apps: ApprovedApplication[]): void {
  const config = getConfig();
  const appsPath = config.approvedAppsPath;
  const dir = path.dirname(appsPath);

  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  fs.writeFileSync(appsPath, JSON.stringify({ applications: apps }, null, 2));
  approvedAppsCache = apps;
}

export function addApprovedApp(app: ApprovedApplication): void {
  const apps = getApprovedApps();
  const existing = apps.findIndex((a) => a.id === app.id);
  if (existing >= 0) {
    apps[existing] = app;
  } else {
    apps.push(app);
  }
  saveApprovedApps(apps);
}

export function removeApprovedApp(appId: string): boolean {
  const apps = getApprovedApps();
  const filtered = apps.filter((a) => a.id !== appId);
  if (filtered.length === apps.length) return false;
  saveApprovedApps(filtered);
  return true;
}

export function getDefaultApprovedApps(): ApprovedApplication[] {
  const system32 = path.join(process.env['SystemRoot'] || 'C:\\Windows', 'System32');

  return [
    {
      id: 'notepad',
      name: 'Notepad',
      description: 'Windows Notepad text editor',
      executablePath: path.join(system32, 'notepad.exe'),
      args: [],
      workingDirectory: undefined,
      environment: {},
      requiresConfirmation: true,
      allowedOrigins: ['*'],
      maxInstances: 5,
      category: 'utility',
      publisher: 'Microsoft Corporation',
    },
    {
      id: 'calculator',
      name: 'Calculator',
      description: 'Windows Calculator',
      executablePath: path.join(system32, 'calc.exe'),
      args: [],
      workingDirectory: undefined,
      environment: {},
      requiresConfirmation: true,
      allowedOrigins: ['*'],
      maxInstances: 3,
      category: 'utility',
      publisher: 'Microsoft Corporation',
    },
    {
      id: 'vscode',
      name: 'Visual Studio Code',
      description: 'Code editor',
      executablePath: path.join(os.homedir(), 'AppData', 'Local', 'Programs', 'Microsoft VS Code', 'Code.exe'),
      args: [],
      workingDirectory: undefined,
      environment: {},
      requiresConfirmation: true,
      allowedOrigins: ['*'],
      maxInstances: 2,
      category: 'development',
      publisher: 'Microsoft Corporation',
    },
    {
      id: 'powershell',
      name: 'PowerShell',
      description: 'Windows PowerShell',
      executablePath: path.join(system32, 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
      args: ['-NoExit'],
      workingDirectory: undefined,
      environment: {},
      requiresConfirmation: true,
      allowedOrigins: ['*'],
      maxInstances: 3,
      category: 'system',
      publisher: 'Microsoft Corporation',
    },
    {
      id: 'cmd',
      name: 'Command Prompt',
      description: 'Windows Command Processor',
      executablePath: path.join(system32, 'cmd.exe'),
      args: ['/k'],
      workingDirectory: undefined,
      environment: {},
      requiresConfirmation: true,
      allowedOrigins: ['*'],
      maxInstances: 3,
      category: 'system',
      publisher: 'Microsoft Corporation',
    },
    {
      id: 'explorer',
      name: 'File Explorer',
      description: 'Windows File Explorer',
      executablePath: path.join(system32, 'explorer.exe'),
      args: [],
      workingDirectory: undefined,
      environment: {},
      requiresConfirmation: false,
      allowedOrigins: ['*'],
      maxInstances: 10,
      category: 'system',
      publisher: 'Microsoft Corporation',
    },
  ];
}

export function validateOrigin(origin: string, allowedOrigins: string[]): boolean {
  let hostname = '';
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    hostname = parsed.hostname.toLowerCase();
  } catch {
    return false;
  }
  for (const allowed of allowedOrigins) {
    if (allowed === '*') return true;
    if (allowed === origin) return true;
    if (allowed.startsWith('*.')) {
      const domain = allowed.slice(2).toLowerCase();
      // Wildcard subdomains only match real subdomains, never lookalikes.
      if (domain && hostname !== domain && hostname.endsWith(`.${domain}`)) return true;
    }
  }
  return false;
}