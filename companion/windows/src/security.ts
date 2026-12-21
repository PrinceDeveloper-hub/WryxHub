//! WryxBridge security helpers: audit logging, redaction, rate limits and
//! request signature / replay canonicalisation shared with the browser client.

import * as crypto from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

const AUDIT_LOG_PATH = path.join(os.homedir(), '.wryxos', 'companion-audit.log');
const MAX_AUDIT_LINE = 2048;
const SENSITIVE_KEY_PATTERN =
  /^(password|passwd|token|hmacKey|hmac|secret|code|pairingCode|signature|authorization|cookie|credential)$/i;

export function redactValue(value: unknown, depth = 0): unknown {
  if (depth > 5) return '[depth-limit]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    return value.length > 400 ? `${value.slice(0, 400)}…` : value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) return value.slice(0, 50).map((item) => redactValue(item, depth + 1));
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        out[key] = '[redacted]';
      } else if (/data$/i.test(key) && typeof entry === 'string' && entry.length > 400) {
        out[key] = `[base64 ${entry.length} chars]`;
      } else {
        out[key] = redactValue(entry, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

export function redactText(text: string): string {
  return text
    .replace(/(password|token|hmacKey|secret|code)\s*[:=]\s*\S+/gi, '$1=[redacted]')
    .replace(/[A-Fa-f0-9]{64,}/g, '[redacted-hex]')
    .slice(0, MAX_AUDIT_LINE);
}

export interface AuditEntry {
  time: string;
  event: string;
  outcome: 'allowed' | 'denied' | 'error' | 'info';
  remote?: string;
  origin?: string;
  detail?: unknown;
}

export function auditEvent(
  event: string,
  outcome: AuditEntry['outcome'],
  detail?: Record<string, unknown>,
): void {
  const entry: AuditEntry = {
    time: new Date().toISOString(),
    event: event.slice(0, 120),
    outcome,
    ...(typeof detail?.remote === 'string' ? { remote: detail.remote } : {}),
    ...(typeof detail?.origin === 'string' ? { origin: detail.origin } : {}),
    ...(detail && Object.keys(detail).some((key) => key !== 'remote' && key !== 'origin')
      ? { detail: redactValue(detail) }
      : {}),
  };
  try {
    const dir = path.dirname(AUDIT_LOG_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const line = `${JSON.stringify(entry).slice(0, MAX_AUDIT_LINE)}\n`;
    fs.appendFileSync(AUDIT_LOG_PATH, line, { mode: 0o600 });
  } catch {
    // Audit logging is best effort and must never break a request.
  }
}

export function getAuditLogPath(): string {
  return AUDIT_LOG_PATH;
}

/** Sliding-window rate limiter keyed by origin / address / session. */
export class RateLimiter {
  private readonly buckets = new Map<string, number[]>();

  allow(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
    const cutoff = now - windowMs;
    const previous = this.buckets.get(key) ?? [];
    const recent = previous.filter((timestamp) => timestamp > cutoff);
    if (recent.length >= limit) {
      this.buckets.set(key, recent);
      return false;
    }
    recent.push(now);
    this.buckets.set(key, recent);
    if (this.buckets.size > 2000) this.prune(now, windowMs);
    return true;
  }

  remaining(key: string, limit: number, windowMs: number, now = Date.now()): number {
    const cutoff = now - windowMs;
    const recent = (this.buckets.get(key) ?? []).filter((timestamp) => timestamp > cutoff);
    this.buckets.set(key, recent);
    return Math.max(0, limit - recent.length);
  }

  reset(key: string): void {
    this.buckets.delete(key);
  }

  clear(): void {
    this.buckets.clear();
  }

  private prune(now: number, windowMs: number): void {
    const cutoff = now - windowMs;
    for (const [key, timestamps] of this.buckets.entries()) {
      if (!timestamps.some((timestamp) => timestamp > cutoff)) this.buckets.delete(key);
    }
  }
}

/** Deterministic JSON encoding (sorted object keys) for request signatures. */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map((item) => (item === undefined ? 'null' : stableStringify(item))).join(',')}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, entry]) => entry !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([key, entry]) => `${JSON.stringify(key)}:${stableStringify(entry)}`).join(',')}}`;
}

export function sha256Hex(value: string | Buffer): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const left = Buffer.from(a, 'utf8');
  const right = Buffer.from(b, 'utf8');
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

export function buildCanonicalRequest(
  message: Record<string, unknown>,
  requestId: string,
  timestamp: number,
  nonce: string,
): string {
  const withoutSignature: Record<string, unknown> = { ...message };
  delete withoutSignature.signature;
  const type = typeof message.type === 'string' ? message.type : '';
  return `${type}\n${requestId}\n${timestamp}\n${nonce}\n${sha256Hex(stableStringify(withoutSignature))}`;
}

export function computeRequestSignature(
  hmacKeyBase64: string,
  message: Record<string, unknown>,
  requestId: string,
  timestamp: number,
  nonce: string,
): string {
  const key = Buffer.from(hmacKeyBase64, 'base64');
  return crypto
    .createHmac('sha256', key)
    .update(buildCanonicalRequest(message, requestId, timestamp, nonce))
    .digest('hex');
}

export function verifyRequestSignature(
  hmacKeyBase64: string,
  message: Record<string, unknown>,
  requestId: string,
  timestamp: number,
  nonce: string,
  signature: string,
): boolean {
  try {
    const expected = computeRequestSignature(hmacKeyBase64, message, requestId, timestamp, nonce);
    return timingSafeEqualHex(expected, signature);
  } catch {
    return false;
  }
}

export function randomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

export function hashPairingCode(pairingId: string, code: string): string {
  return crypto.createHash('sha256').update(`${pairingId}:${code}`).digest('hex');
}
