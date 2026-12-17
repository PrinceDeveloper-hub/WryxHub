//! WryxOS Security Hardening
//!
//! Implements permission validation, path sanitization, input validation,
//! audit logging, and security policy enforcement.

import { readStoredJson, writeStoredJson } from './store';

export interface SecurityConfig {
  strictPathValidation: boolean;
  allowAbsolutePaths: boolean;
  maxPathLength: number;
  blockedPaths: string[];
  allowedSchemes: string[];
  maxRequestSize: number;
  auditLogEnabled: boolean;
  auditLogMaxEntries: number;
  sessionTimeout: number;
  maxFailedAttempts: number;
  lockoutDuration: number;
}

export interface PermissionCheck {
  resource: string;
  action: string;
  granted: boolean;
  reason?: string;
}

export interface AuditEntry {
  id: string;
  timestamp: number;
  userId?: string;
  sessionId?: string;
  action: string;
  resource: string;
  result: 'allowed' | 'denied' | 'error';
  details?: Record<string, any>;
  ip?: string;
  userAgent?: string;
}

export interface SecurityPolicy {
  name: string;
  rules: SecurityRule[];
  defaultAction: 'allow' | 'deny';
}

export interface SecurityRule {
  resource: string;
  actions: string[];
  condition?: (context: SecurityContext) => boolean;
  action: 'allow' | 'deny';
}

export interface SecurityContext {
  userId?: string;
  sessionId?: string;
  ip?: string;
  userAgent?: string;
  resource: string;
  action: string;
  metadata?: Record<string, any>;
}

const DEFAULT_CONFIG: SecurityConfig = {
  strictPathValidation: true,
  allowAbsolutePaths: true,
  maxPathLength: 4096,
  blockedPaths: [
    '/etc/',
    '/proc/',
    '/sys/',
    '/dev/',
    '/root/',
    '/boot/',
    'C:\\Windows\\',
    'C:\\Program Files\\',
    'C:\\Program Files (x86)\\',
  ],
  allowedSchemes: ['file', 'https', 'wss'],
  maxRequestSize: 10 * 1024 * 1024, // 10 MB
  auditLogEnabled: true,
  auditLogMaxEntries: 10000,
  sessionTimeout: 30 * 60 * 1000, // 30 minutes
  maxFailedAttempts: 5,
  lockoutDuration: 15 * 60 * 1000, // 15 minutes
};

const SECURITY_STATE_KEY = 'wryxos-security-state-v1';

function sanitizeSecurityConfig(raw: Partial<SecurityConfig> | undefined): SecurityConfig {
  const base = { ...DEFAULT_CONFIG };
  if (!raw || typeof raw !== 'object') return base;
  const maxPathLength = Number(raw.maxPathLength);
  const maxRequestSize = Number(raw.maxRequestSize);
  const auditLogMaxEntries = Number(raw.auditLogMaxEntries);
  const sessionTimeout = Number(raw.sessionTimeout);
  const maxFailedAttempts = Number(raw.maxFailedAttempts);
  const lockoutDuration = Number(raw.lockoutDuration);
  const blockedPaths = Array.isArray(raw.blockedPaths)
    ? raw.blockedPaths.filter((p): p is string => typeof p === 'string' && p.length > 0)
    : base.blockedPaths;
  const allowedSchemes = Array.isArray(raw.allowedSchemes)
    ? raw.allowedSchemes.filter((s): s is string => typeof s === 'string' && /^[a-z][a-z0-9+.-]*$/i.test(s))
    : base.allowedSchemes;
  return {
    strictPathValidation: typeof raw.strictPathValidation === 'boolean' ? raw.strictPathValidation : base.strictPathValidation,
    allowAbsolutePaths: typeof raw.allowAbsolutePaths === 'boolean' ? raw.allowAbsolutePaths : base.allowAbsolutePaths,
    maxPathLength: Number.isFinite(maxPathLength) ? Math.min(65536, Math.max(64, Math.floor(maxPathLength))) : base.maxPathLength,
    blockedPaths: blockedPaths.length > 0 ? blockedPaths : base.blockedPaths,
    allowedSchemes: allowedSchemes.length > 0 ? allowedSchemes : base.allowedSchemes,
    maxRequestSize: Number.isFinite(maxRequestSize) ? Math.min(100 * 1024 * 1024, Math.max(1024, Math.floor(maxRequestSize))) : base.maxRequestSize,
    auditLogEnabled: typeof raw.auditLogEnabled === 'boolean' ? raw.auditLogEnabled : base.auditLogEnabled,
    auditLogMaxEntries: Number.isFinite(auditLogMaxEntries) ? Math.min(50000, Math.max(50, Math.floor(auditLogMaxEntries))) : base.auditLogMaxEntries,
    sessionTimeout: Number.isFinite(sessionTimeout) ? Math.min(24 * 60 * 60 * 1000, Math.max(60000, Math.floor(sessionTimeout))) : base.sessionTimeout,
    maxFailedAttempts: Number.isFinite(maxFailedAttempts) ? Math.min(100, Math.max(1, Math.floor(maxFailedAttempts))) : base.maxFailedAttempts,
    lockoutDuration: Number.isFinite(lockoutDuration) ? Math.min(24 * 60 * 60 * 1000, Math.max(10000, Math.floor(lockoutDuration))) : base.lockoutDuration,
  };
}

function isAuditEntry(value: unknown): value is AuditEntry {
  if (!value || typeof value !== 'object') return false;
  const entry = value as AuditEntry;
  return (
    typeof entry.id === 'string' &&
    typeof entry.timestamp === 'number' &&
    typeof entry.action === 'string' &&
    typeof entry.resource === 'string' &&
    (entry.result === 'allowed' || entry.result === 'denied' || entry.result === 'error')
  );
}

interface PersistedSecurityState {
  config: SecurityConfig;
  auditLog: AuditEntry[];
}

const persistedSecurity = readStoredJson<Partial<PersistedSecurityState> | null>(SECURITY_STATE_KEY, null);
let config: SecurityConfig = sanitizeSecurityConfig(persistedSecurity?.config);
const auditLog: AuditEntry[] = Array.isArray(persistedSecurity?.auditLog)
  ? persistedSecurity!.auditLog.filter(isAuditEntry).slice(-config.auditLogMaxEntries)
  : [];
const failedAttempts = new Map<string, { count: number; lockedUntil: number }>();
const policies = new Map<string, SecurityPolicy>();
const securityListeners = new Set<(entry: AuditEntry) => void>();

function persistSecurityState(): void {
  writeStoredJson(SECURITY_STATE_KEY, {
    config,
    auditLog: auditLog.slice(-config.auditLogMaxEntries),
  } satisfies PersistedSecurityState);
}

function generateId(): string {
  return `sec-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function emitAuditEntry(entry: AuditEntry): void {
  if (!config.auditLogEnabled) return;

  auditLog.push(entry);
  if (auditLog.length > config.auditLogMaxEntries) {
    auditLog.shift();
  }
  persistSecurityState();

  for (const listener of securityListeners) {
    try {
      listener(entry);
    } catch {
      // Ignore
    }
  }
}

export function configureSecurity(customConfig: Partial<SecurityConfig>): void {
  config = sanitizeSecurityConfig({ ...config, ...customConfig });
  persistSecurityState();
}

export function getSecurityConfig(): SecurityConfig {
  return { ...config };
}

// Path validation and sanitization
export function sanitizePath(path: string): string {
  if (!path) return '';

  // Remove null bytes
  let sanitized = path.replace(/\0/g, '');

  // Normalize path separators
  sanitized = sanitized.replace(/\\/g, '/');

  // Remove duplicate slashes
  sanitized = sanitized.replace(/\/+/g, '/');

  // Remove trailing slash (except root)
  if (sanitized.length > 1 && sanitized.endsWith('/')) {
    sanitized = sanitized.slice(0, -1);
  }

  // Length check
  if (sanitized.length > config.maxPathLength) {
    throw new Error(`Path exceeds maximum length of ${config.maxPathLength}`);
  }

  return sanitized;
}

export function validatePath(path: string, basePath = '/'): { valid: boolean; sanitized: string; error?: string } {
  try {
    const sanitized = sanitizePath(path);

    // Check for path traversal
    if (sanitized.includes('..')) {
      return { valid: false, sanitized, error: 'Path traversal detected' };
    }

    // Check blocked paths
    for (const blocked of config.blockedPaths) {
      if (sanitized.startsWith(blocked) || sanitized === blocked.replace(/\/$/, '')) {
        return { valid: false, sanitized, error: `Access to blocked path: ${blocked}` };
      }
    }

    // Ensure path is within base path
    if (!sanitized.startsWith(basePath) && sanitized !== basePath.replace(/\/$/, '')) {
      if (config.strictPathValidation) {
        return { valid: false, sanitized, error: `Path outside allowed base: ${basePath}` };
      }
    }

    // Check for absolute paths if not allowed
    if (!config.allowAbsolutePaths && sanitized.startsWith('/')) {
      return { valid: false, sanitized, error: 'Absolute paths not allowed' };
    }

    return { valid: true, sanitized };
  } catch (error) {
    return { valid: false, sanitized: path, error: String(error) };
  }
}

export function isPathAllowed(path: string, basePath = '/'): boolean {
  return validatePath(path, basePath).valid;
}

// URL/Scheme validation
export function validateUrl(url: string): { valid: boolean; error?: string } {
  try {
    const parsed = new URL(url);

    if (!config.allowedSchemes.includes(parsed.protocol.replace(':', ''))) {
      return { valid: false, error: `Scheme ${parsed.protocol} not allowed` };
    }

    // Check for localhost/private IPs if needed
    const hostname = parsed.hostname;
    if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1') {
      // Allow localhost by default
    }

    return { valid: true };
  } catch {
    return { valid: false, error: 'Invalid URL' };
  }
}

// Input validation
export function validateInput(input: string, maxLength = 10000): { valid: boolean; error?: string } {
  if (input.length > maxLength) {
    return { valid: false, error: `Input exceeds maximum length of ${maxLength}` };
  }

  // Check for null bytes
  if (input.includes('\0')) {
    return { valid: false, error: 'Null bytes not allowed' };
  }

  // Check for control characters (except newline, tab)
  if (/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(input)) {
    return { valid: false, error: 'Control characters not allowed' };
  }

  return { valid: true };
}

export function sanitizeInput(input: string): string {
  return input
    .replace(/\0/g, '')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .trim();
}

// Permission checking
export function checkPermission(context: SecurityContext): PermissionCheck {
  // Find matching policy
  for (const policy of policies.values()) {
    for (const rule of policy.rules) {
      if (matchesRule(rule, context)) {
        const granted = rule.action === 'allow';
        return {
          resource: context.resource,
          action: context.action,
          granted,
          reason: granted ? 'Allowed by policy' : 'Denied by policy',
        };
      }
    }
  }

  // Default action
  return {
    resource: context.resource,
    action: context.action,
    granted: false,
    reason: 'No matching policy, default deny',
  };
}

function matchesRule(rule: SecurityRule, context: SecurityContext): boolean {
  // Simple resource matching (supports wildcards)
  const resourcePattern = rule.resource.replace(/\*/g, '.*');
  if (!new RegExp(`^${resourcePattern}$`).test(context.resource)) {
    return false;
  }

  if (!rule.actions.includes(context.action) && !rule.actions.includes('*')) {
    return false;
  }

  if (rule.condition && !rule.condition(context)) {
    return false;
  }

  return true;
}

export function registerPolicy(policy: SecurityPolicy): void {
  policies.set(policy.name, policy);
}

export function unregisterPolicy(name: string): boolean {
  return policies.delete(name);
}

export function getPolicy(name: string): SecurityPolicy | undefined {
  return policies.get(name);
}

export function getAllPolicies(): SecurityPolicy[] {
  return Array.from(policies.values());
}

// Audit logging
export function addAuditEntry(action: string, resource: string, result: 'allowed' | 'denied' | 'error', details?: Record<string, any>): void {
  const entry: AuditEntry = {
    id: generateId(),
    timestamp: Date.now(),
    action,
    resource,
    result,
    details,
  };

  emitAuditEntry(entry);
}

export function getAuditLog(limit = 100, offset = 0): AuditEntry[] {
  return auditLog.slice(offset, offset + limit).reverse();
}

export function getAuditLogByResource(resource: string, limit = 100): AuditEntry[] {
  return auditLog
    .filter((entry) => entry.resource === resource)
    .slice(0, limit)
    .reverse();
}

export function getAuditLogByAction(action: string, limit = 100): AuditEntry[] {
  return auditLog
    .filter((entry) => entry.action === action)
    .slice(0, limit)
    .reverse();
}

export function onAuditEntry(listener: (entry: AuditEntry) => void): () => void {
  securityListeners.add(listener);
  return () => securityListeners.delete(listener);
}

export function clearAuditLog(): void {
  auditLog.length = 0;
  persistSecurityState();
}

// Failed attempt tracking (for brute force protection)
export function recordFailedAttempt(identifier: string): { locked: boolean; remainingAttempts: number } {
  const now = Date.now();
  const record = failedAttempts.get(identifier) || { count: 0, lockedUntil: 0 };

  if (record.lockedUntil > now) {
    return { locked: true, remainingAttempts: 0 };
  }

  record.count++;
  if (record.count >= config.maxFailedAttempts) {
    record.lockedUntil = now + config.lockoutDuration;
    record.count = 0; // Reset count after lockout
  }

  failedAttempts.set(identifier, record);

  return {
    locked: record.lockedUntil > now,
    remainingAttempts: Math.max(0, config.maxFailedAttempts - record.count),
  };
}

export function clearFailedAttempts(identifier: string): void {
  failedAttempts.delete(identifier);
}

export function isLocked(identifier: string): boolean {
  const record = failedAttempts.get(identifier);
  if (!record) return false;
  return record.lockedUntil > Date.now();
}

export function getLockoutInfo(identifier: string): { locked: boolean; lockedUntil?: number } {
  const record = failedAttempts.get(identifier);
  if (!record) return { locked: false };
  return {
    locked: record.lockedUntil > Date.now(),
    lockedUntil: record.lockedUntil > Date.now() ? record.lockedUntil : undefined,
  };
}

// Security policy helpers
export function createDefaultPolicies(): void {
  // Filesystem policy
  registerPolicy({
    name: 'filesystem',
    defaultAction: 'deny',
    rules: [
      {
        resource: '/home/wryx/**',
        actions: ['read', 'write', 'create', 'delete', 'list'],
        action: 'allow',
      },
      {
        resource: '/apps/**',
        actions: ['read', 'execute'],
        action: 'allow',
      },
    ],
  });

  // Network policy
  registerPolicy({
    name: 'network',
    defaultAction: 'deny',
    rules: [
      {
        resource: 'https://*/*',
        actions: ['fetch', 'websocket'],
        action: 'allow',
        condition: (ctx) => {
          try {
            const url = new URL(ctx.resource);
            return !url.hostname.endsWith('.internal') && !url.hostname.includes('localhost');
          } catch {
            return false;
          }
        },
      },
      {
        resource: 'wss://*/*',
        actions: ['websocket'],
        action: 'allow',
      },
    ],
  });

  // Process policy
  registerPolicy({
    name: 'process',
    defaultAction: 'deny',
    rules: [
      {
        resource: 'process:*',
        actions: ['list', 'info'],
        action: 'allow',
      },
      {
        resource: 'process:*',
        actions: ['kill'],
        action: 'deny',
        condition: (ctx) => ctx.metadata?.protected === true,
      },
      {
        resource: 'process:*',
        actions: ['kill'],
        action: 'allow',
        condition: (ctx) => ctx.metadata?.protected !== true,
      },
    ],
  });

  // Settings policy
  registerPolicy({
    name: 'settings',
    defaultAction: 'deny',
    rules: [
      {
        resource: 'settings:*',
        actions: ['read'],
        action: 'allow',
      },
      {
        resource: 'settings:storage',
        actions: ['write'],
        action: 'allow',
        condition: (ctx) => ctx.userId === 'admin',
      },
    ],
  });
}

// Initialize default policies
createDefaultPolicies();

// Security headers for HTTP responses (if serving)
export function getSecurityHeaders(): Record<string, string> {
  return {
    'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self' wss: https:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'X-XSS-Protection': '1; mode=block',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  };
}

// CSP nonce generation
export function generateCspNonce(): string {
  const array = new Uint8Array(16);
  crypto.getRandomValues(array);
  return btoa(String.fromCharCode(...array));
}