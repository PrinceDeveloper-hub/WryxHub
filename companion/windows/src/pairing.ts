//! WryxOS Windows Companion Pairing & Session Manager
//!
//! Default loopback mode pairs allowed browser origins automatically without
//! a code. When `requirePairingCode: true` (or on a non-loopback remote bind),
//! explicit user approval is required: the companion generates a 6-digit
//! one-time code (printed to the companion console and written to
//! `~/.wryxos/pairing-code.txt` for the interactive desktop user), and the
//! browser must echo it back together with the pairing id.
//!
//! Completed pairings become persistent device-bound sessions. Session token
//! hashes and HMAC signing keys are stored with Windows DPAPI; every request
//! must carry a timestamp, unique nonce and HMAC-SHA256 signature over the
//! canonical request. Expired, revoked, replayed and unsigned requests are
//! rejected and recorded in the audit log.

import * as crypto from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { getConfig, validateOrigin } from './config';
import { secureLoadJson, secureSaveJson } from './secureStore';
import {
  RateLimiter,
  auditEvent,
  hashPairingCode,
  redactText,
  sha256Hex,
  timingSafeEqualHex,
  verifyRequestSignature,
} from './security';
import {
  CompanionSessionInfo,
  PairingInfo,
  PairingRequest,
  PairingResponse,
  ValidateTokenRequest,
  COMPANION_PROTOCOL_VERSION,
  SESSION_TOKEN_TTL_MS,
} from './types';

const PAIRING_CODE_PATH = path.join(os.homedir(), '.wryxos', 'pairing-code.txt');
const SESSION_STORE_NAME = 'companion-sessions-v1';
const IDENTITY_STORE_NAME = 'companion-device-v1';
const CLOCK_SKEW_MS = 2 * 60 * 1000;
const REPLAY_WINDOW_MS = 5 * 60 * 1000;
const MAX_ACTIVE_SESSIONS = 24;
const MAX_PENDING_PAIRINGS = 16;

interface StoredIdentity {
  deviceId: string;
  deviceName: string;
  createdAt: number;
}

interface StoredSessions {
  sessions: CompanionSessionInfo[];
}

interface VerifiedRequest {
  ok: boolean;
  session?: CompanionSessionInfo;
  token?: string;
  error?: string;
  code?: 'missing_auth' | 'invalid_token' | 'expired' | 'revoked' | 'replay' | 'invalid_signature' | 'invalid_timestamp' | 'origin_mismatch';
}

const pendingPairings = new Map<string, PairingInfo>();
const sessions = new Map<string, CompanionSessionInfo>();
const replayCache = new Map<string, Map<string, number>>();
const pairingLimiter = new RateLimiter();
let identityCache: StoredIdentity | null = null;
let sessionsLoaded = false;

function ensureIdentity(): StoredIdentity {
  if (identityCache) return identityCache;
  try {
    const stored = secureLoadJson<StoredIdentity>(IDENTITY_STORE_NAME);
    if (stored?.deviceId && stored.deviceName) {
      identityCache = stored;
      return stored;
    }
  } catch (error) {
    console.error('[Security] Unable to load secure device identity; creating a new one:', redactText(String(error)));
  }
  const created: StoredIdentity = {
    deviceId: crypto.randomUUID(),
    deviceName: os.hostname() || 'Windows companion',
    createdAt: Date.now(),
  };
  identityCache = created;
  try {
    secureSaveJson(IDENTITY_STORE_NAME, created);
  } catch (error) {
    console.error('[Security] Unable to persist device identity with DPAPI:', redactText(String(error)));
  }
  return created;
}

export function getDeviceIdentity(): { deviceId: string; deviceName: string } {
  const identity = ensureIdentity();
  return { deviceId: identity.deviceId, deviceName: identity.deviceName };
}

function ensureSessionsLoaded(): void {
  if (sessionsLoaded) return;
  sessionsLoaded = true;
  try {
    const stored = secureLoadJson<StoredSessions>(SESSION_STORE_NAME);
    if (stored && Array.isArray(stored.sessions)) {
      const now = Date.now();
      for (const session of stored.sessions) {
        if (
          session &&
          typeof session.sessionId === 'string' &&
          typeof session.tokenHash === 'string' &&
          typeof session.hmacKey === 'string' &&
          typeof session.expiresAt === 'number' &&
          session.expiresAt > now &&
          !session.revokedAt
        ) {
          sessions.set(session.sessionId, session);
        }
      }
    }
  } catch (error) {
    console.error('[Security] Unable to load pairing sessions; existing sessions must re-pair:', redactText(String(error)));
  }
  cleanupExpiredSessions();
}

function persistSessions(): void {
  const now = Date.now();
  const active = Array.from(sessions.values())
    .filter((session) => session.expiresAt > now && !session.revokedAt)
    .sort((a, b) => b.lastUsedAt - a.lastUsedAt)
    .slice(0, MAX_ACTIVE_SESSIONS);
  sessions.clear();
  for (const session of active) sessions.set(session.sessionId, session);
  try {
    secureSaveJson(SESSION_STORE_NAME, { sessions: active } satisfies StoredSessions);
  } catch (error) {
    console.error('[Security] Unable to persist pairing sessions with DPAPI:', redactText(String(error)));
  }
}

function removePairingCodeFile(): void {
  try {
    if (fs.existsSync(PAIRING_CODE_PATH)) fs.unlinkSync(PAIRING_CODE_PATH);
  } catch {
    // Best effort cleanup; the code still expires in memory.
  }
}

function writePairingCodeFile(code: string): void {
  try {
    const dir = path.dirname(PAIRING_CODE_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    fs.writeFileSync(PAIRING_CODE_PATH, `${code}\n`, { mode: 0o600 });
  } catch (error) {
    console.warn('[Security] Unable to write pairing code file:', redactText(String(error)));
  }
}

export function generateToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function generateRequestId(): string {
  return crypto.randomBytes(16).toString('hex');
}

function invalidOriginResponse(origin: string): PairingResponse {
  return { type: 'pairing_response', success: false, error: `Origin not allowed: ${origin}` };
}

function checkProtocol(request: PairingRequest): string | null {
  const version = request.clientInfo?.wryxosVersion;
  if (version !== COMPANION_PROTOCOL_VERSION) {
    return `Protocol version mismatch. Expected ${COMPANION_PROTOCOL_VERSION}, got ${String(version ?? 'unknown')}`;
  }
  return null;
}

function beginPairing(request: PairingRequest, origin: string): PairingResponse {
  const config = getConfig();
  if (!pairingLimiter.allow(`pair-begin:${origin}`, 6, 10 * 60 * 1000)) {
    auditEvent('pairing_begin', 'denied', { origin, reason: 'rate_limited' });
    return { type: 'pairing_response', success: false, error: 'Too many pairing attempts; wait a few minutes and try again' };
  }
  cleanupExpiredPairings();
  if (pendingPairings.size >= MAX_PENDING_PAIRINGS) {
    // Drop the oldest pending request rather than allowing unbounded memory.
    const oldest = Array.from(pendingPairings.values()).sort((a, b) => a.createdAt - b.createdAt)[0];
    if (oldest) pendingPairings.delete(oldest.pairingId);
  }

  const pairingId = crypto.randomBytes(16).toString('hex');
  const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
  const now = Date.now();
  const expiresAt = now + Math.max(30_000, config.pairingTokenExpiryMs || 5 * 60 * 1000);
  const info: PairingInfo = {
    pairingId,
    origin,
    createdAt: now,
    expiresAt,
    attempts: 0,
    maxAttempts: Math.max(1, Math.min(10, config.maxPairingAttempts || 3)),
    confirmed: false,
    codeHash: hashPairingCode(pairingId, code),
    clientName: typeof request.clientInfo?.userAgent === 'string'
      ? request.clientInfo.userAgent.slice(0, 120)
      : undefined,
  };
  pendingPairings.set(pairingId, info);
  writePairingCodeFile(code);
  console.log('');
  console.log('╔═══════════════════════════════════════════════════════════╗');
  console.log(`║  WryxBridge pairing code: ${code}                            ║`);
  console.log('║  Enter this code in WryxOS Settings → System Integration. ║');
  console.log(`║  Expires in ${Math.round((expiresAt - now) / 60000)} minutes.                                   ║`);
  console.log('╚═══════════════════════════════════════════════════════════╝');
  console.log('');
  auditEvent('pairing_begin', 'allowed', { origin, pairingId });

  const response: PairingResponse = {
    type: 'pairing_response',
    success: false,
    pending: true,
    requiresApproval: true,
    pairingId,
    expiresAt,
    error: 'Pairing approval required. Enter the 6-digit code shown in the WryxBridge companion console or ~/.wryxos/pairing-code.txt.',
  };
  return response;
}

function createSession(origin: string, clientHint?: string): PairingResponse {
  const config = getConfig();
  const identity = getDeviceIdentity();
  const token = generateToken();
  const hmacKey = crypto.randomBytes(32).toString('base64');
  const now = Date.now();
  const ttl = Math.max(5 * 60 * 1000, config.sessionTtlMs ?? SESSION_TOKEN_TTL_MS);
  const session: CompanionSessionInfo = {
    sessionId: crypto.randomBytes(16).toString('hex'),
    tokenHash: sha256Hex(token),
    hmacKey,
    deviceId: identity.deviceId,
    deviceName: identity.deviceName,
    origin,
    clientName: clientHint?.slice(0, 120),
    createdAt: now,
    expiresAt: now + ttl,
    lastUsedAt: now,
  };
  sessions.set(session.sessionId, session);
  persistSessions();

  return {
    type: 'pairing_response',
    success: true,
    token,
    hmacKey,
    deviceId: identity.deviceId,
    deviceName: identity.deviceName,
    sessionId: session.sessionId,
    expiresAt: session.expiresAt,
  };
}

function isLoopbackHost(host: string): boolean {
  return ['127.0.0.1', 'localhost', '::1'].includes(String(host).toLowerCase());
}

/**
 * Default loopback mode: an allowed origin can pair without a 6-digit code.
 * Remote binds (allowRemote + TLS) still require code approval.
 */
function autoApprovePairing(request: PairingRequest, origin: string): PairingResponse {
  cleanupExpiredPairings();
  removePairingCodeFile();
  const clientHint = typeof request.clientInfo?.userAgent === 'string'
    ? request.clientInfo.userAgent
    : undefined;
  const response = createSession(origin, clientHint);
  auditEvent('pairing_begin', 'allowed', {
    origin,
    mode: 'auto_loopback',
    sessionId: response.sessionId,
    deviceId: response.deviceId,
  });
  return response;
}

function confirmPairingByCode(
  pairingId: string,
  code: string,
  origin: string,
  clientHint?: string,
): PairingResponse {
  cleanupExpiredPairings();
  const info = pendingPairings.get(pairingId);
  if (!info) {
    auditEvent('pairing_confirm', 'denied', { origin, reason: 'unknown_or_expired' });
    return { type: 'pairing_response', success: false, error: 'Pairing request not found or expired' };
  }
  if (info.origin !== origin) {
    auditEvent('pairing_confirm', 'denied', { origin, reason: 'origin_mismatch' });
    return { type: 'pairing_response', success: false, error: 'Pairing origin mismatch' };
  }
  if (Date.now() > info.expiresAt) {
    pendingPairings.delete(pairingId);
    removePairingCodeFile();
    return { type: 'pairing_response', success: false, error: 'Pairing code expired; request a new code' };
  }
  const normalized = typeof code === 'string' ? code.trim() : '';
  if (!/^\d{6}$/.test(normalized)) {
    info.attempts += 1;
    auditEvent('pairing_confirm', 'denied', { origin, pairingId, reason: 'invalid_format' });
    return { type: 'pairing_response', success: false, error: 'Enter the 6-digit pairing code' };
  }
  const candidateHash = hashPairingCode(pairingId, normalized);
  if (!timingSafeEqualHex(candidateHash, info.codeHash)) {
    info.attempts += 1;
    if (info.attempts >= info.maxAttempts) {
      pendingPairings.delete(pairingId);
      removePairingCodeFile();
      auditEvent('pairing_confirm', 'denied', { origin, pairingId, reason: 'max_attempts' });
      return { type: 'pairing_response', success: false, error: 'Too many incorrect codes; pairing request locked' };
    }
    auditEvent('pairing_confirm', 'denied', {
      origin,
      pairingId,
      reason: 'bad_code',
      attempts: info.attempts,
    });
    return {
      type: 'pairing_response',
      success: false,
      error: `Incorrect pairing code (${info.maxAttempts - info.attempts} attempt${info.maxAttempts - info.attempts === 1 ? '' : 's'} left)`,
    };
  }

  info.confirmed = true;
  pendingPairings.delete(pairingId);
  removePairingCodeFile();
  pairingLimiter.reset(`pair-begin:${origin}`);

  const response = createSession(origin, clientHint || info.clientName);
  auditEvent('pairing_confirm', 'allowed', {
    origin,
    pairingId,
    sessionId: response.sessionId,
    deviceId: response.deviceId,
  });
  return response;
}

/** Backwards-compatible entry point: starts pairing or confirms when a code is supplied. */
export function handlePairingRequest(request: PairingRequest): PairingResponse {
  const config = getConfig();
  const origin = typeof request.origin === 'string' ? request.origin : '';
  if (!validateOrigin(origin, config.allowedOrigins)) {
    auditEvent('pairing_begin', 'denied', { origin, reason: 'origin_not_allowed' });
    return invalidOriginResponse(origin);
  }
  const protocolError = checkProtocol(request);
  if (protocolError) {
    auditEvent('pairing_begin', 'denied', { origin, reason: 'protocol_mismatch' });
    return { type: 'pairing_response', success: false, error: protocolError };
  }
  if (typeof request.pairingId === 'string' && typeof request.code === 'string') {
    return confirmPairingByCode(
      request.pairingId,
      request.code,
      origin,
      typeof request.clientInfo?.userAgent === 'string' ? request.clientInfo.userAgent : undefined,
    );
  }
  if (config.requirePairingCode !== true && isLoopbackHost(config.host)) {
    return autoApprovePairing(request, origin);
  }
  return beginPairing(request, origin);
}

export function confirmPairingWithCode(
  pairingId: string,
  code: string,
  origin: string,
  clientInfo?: { userAgent?: string },
): PairingResponse {
  const config = getConfig();
  if (!validateOrigin(origin, config.allowedOrigins)) {
    return invalidOriginResponse(origin);
  }
  return confirmPairingByCode(pairingId, code, origin, clientInfo?.userAgent);
}

function findSessionByToken(token: string): CompanionSessionInfo | undefined {
  if (typeof token !== 'string' || token.length < 32) return undefined;
  ensureSessionsLoaded();
  const tokenHash = sha256Hex(token);
  for (const session of sessions.values()) {
    if (timingSafeEqualHex(session.tokenHash, tokenHash)) return session;
  }
  return undefined;
}

/** Validate a bearer token/session (origin-bound). Signature/replay checks happen in verifySignedRequest. */
export function validatePairingToken(
  token: string,
  origin: string,
): { valid: boolean; session?: CompanionSessionInfo; error?: string; code?: VerifiedRequest['code'] } {
  ensureSessionsLoaded();
  const session = findSessionByToken(token);
  if (!session) return { valid: false, error: 'Invalid or revoked pairing session', code: 'invalid_token' };
  if (session.revokedAt) return { valid: false, error: 'Pairing session revoked', code: 'revoked' };
  if (session.expiresAt <= Date.now()) {
    sessions.delete(session.sessionId);
    persistSessions();
    return { valid: false, error: 'Pairing session expired; pair again', code: 'expired' };
  }
  if (session.origin !== origin) {
    return { valid: false, error: 'Session origin mismatch', code: 'origin_mismatch' };
  }
  return { valid: true, session };
}

/**
 * Verify the signed envelope for every authenticated request:
 * HMAC-SHA256 signature, timestamp within ±2 minutes, nonce never seen within
 * the replay window for this session, and a valid non-revoked session.
 */
export function verifySignedRequest(message: Record<string, unknown>, origin: string): VerifiedRequest {
  ensureSessionsLoaded();
  const token = typeof message.token === 'string' ? message.token : '';
  if (!token) return { ok: false, error: 'Authentication required', code: 'missing_auth' };
  const base = validatePairingToken(token, origin);
  if (!base.valid || !base.session) return { ok: false, error: base.error, code: base.code };

  const requestId = typeof message.requestId === 'string' ? message.requestId : '';
  const timestamp = typeof message.timestamp === 'number' ? message.timestamp : Number.NaN;
  const nonce = typeof message.nonce === 'string' ? message.nonce : '';
  const signature = typeof message.signature === 'string' ? message.signature : '';

  if (!requestId || requestId.length > 128) {
    return { ok: false, error: 'Missing request id', code: 'invalid_signature' };
  }
  if (!Number.isFinite(timestamp) || Math.abs(Date.now() - timestamp) > CLOCK_SKEW_MS) {
    return { ok: false, error: 'Request timestamp outside allowed window', code: 'invalid_timestamp' };
  }
  if (!/^[A-Za-z0-9._~-]{8,128}$/.test(nonce)) {
    return { ok: false, error: 'Missing or invalid request nonce', code: 'invalid_signature' };
  }
  if (!/^[a-f0-9]{64}$/i.test(signature)) {
    return { ok: false, error: 'Missing request signature', code: 'invalid_signature' };
  }

  const session = base.session;
  const now = Date.now();
  const seen = replayCache.get(session.sessionId) ?? new Map<string, number>();
  for (const [key, at] of seen.entries()) {
    if (now - at > REPLAY_WINDOW_MS) seen.delete(key);
  }
  const replayKey = `${nonce}:${requestId}`;
  if (seen.has(replayKey)) {
    auditEvent('auth_replay', 'denied', { origin, sessionId: session.sessionId });
    return { ok: false, error: 'Replayed request rejected', code: 'replay' };
  }

  const validSignature = verifyRequestSignature(
    session.hmacKey,
    message,
    requestId,
    timestamp,
    nonce,
    signature,
  );
  if (!validSignature) {
    auditEvent('auth_signature', 'denied', { origin, sessionId: session.sessionId, type: message.type });
    return { ok: false, error: 'Invalid request signature', code: 'invalid_signature' };
  }

  seen.set(replayKey, now);
  replayCache.set(session.sessionId, seen);
  if (replayCache.size > 100) {
    const oldestKey = replayCache.keys().next().value;
    if (oldestKey && oldestKey !== session.sessionId) replayCache.delete(oldestKey);
  }

  session.lastUsedAt = now;
  sessions.set(session.sessionId, session);
  return { ok: true, session, token };
}

/** Signed token validation used by the browser when restoring a saved pairing. */
export function handleValidateTokenRequest(
  message: ValidateTokenRequest,
  origin: string,
): { type: 'validate_token_response'; success: boolean; expiresAt?: number; deviceId?: string; sessionId?: string; error?: string } {
  const verified = verifySignedRequest(message as unknown as Record<string, unknown>, origin);
  if (!verified.ok || !verified.session) {
    return { type: 'validate_token_response', success: false, error: verified.error };
  }
  return {
    type: 'validate_token_response',
    success: true,
    expiresAt: verified.session.expiresAt,
    deviceId: verified.session.deviceId,
    sessionId: verified.session.sessionId,
  };
}

export function revokeSessionByToken(token: string, origin: string): boolean {
  ensureSessionsLoaded();
  const session = findSessionByToken(token);
  if (!session || session.origin !== origin) return false;
  session.revokedAt = Date.now();
  sessions.delete(session.sessionId);
  replayCache.delete(session.sessionId);
  persistSessions();
  auditEvent('session_revoke', 'allowed', { origin, sessionId: session.sessionId });
  return true;
}

export function revokeSessionById(sessionId: string): boolean {
  ensureSessionsLoaded();
  const session = sessions.get(sessionId);
  if (!session) return false;
  sessions.delete(sessionId);
  replayCache.delete(sessionId);
  persistSessions();
  auditEvent('session_revoke', 'allowed', { sessionId });
  return true;
}

export function revokeAllSessions(): number {
  ensureSessionsLoaded();
  const count = sessions.size;
  sessions.clear();
  replayCache.clear();
  persistSessions();
  auditEvent('session_revoke_all', 'allowed', { count });
  return count;
}

export function listSessions(): Array<Omit<CompanionSessionInfo, 'hmacKey' | 'tokenHash'>> {
  ensureSessionsLoaded();
  cleanupExpiredSessions();
  return Array.from(sessions.values()).map(({ hmacKey: _hmacKey, tokenHash: _tokenHash, ...rest }) => ({ ...rest }));
}

export function restoreClientSession(token: string, origin: string): CompanionSessionInfo | null {
  const validation = validatePairingToken(token, origin);
  return validation.valid && validation.session ? validation.session : null;
}

export function getActivePairings(): PairingInfo[] {
  cleanupExpiredPairings();
  return Array.from(pendingPairings.values());
}

export function cleanupExpiredPairings(now = Date.now()): void {
  let removed = false;
  for (const [pairingId, info] of pendingPairings.entries()) {
    if (info.expiresAt <= now || info.attempts >= info.maxAttempts) {
      pendingPairings.delete(pairingId);
      removed = true;
    }
  }
  if (removed && pendingPairings.size === 0) removePairingCodeFile();
}

export function cleanupExpiredSessions(now = Date.now()): void {
  let changed = false;
  for (const [sessionId, session] of sessions.entries()) {
    if (session.expiresAt <= now || session.revokedAt) {
      sessions.delete(sessionId);
      replayCache.delete(sessionId);
      changed = true;
    }
  }
  if (changed && sessionsLoaded) persistSessions();
}

// Keep compatibility helpers used by older code paths.
export function confirmPairing(_token: string): boolean {
  return false;
}

export function revokePairing(token: string): boolean {
  ensureSessionsLoaded();
  const session = findSessionByToken(token);
  if (!session) return false;
  return revokeSessionById(session.sessionId);
}

export function getPairingCodeFilePath(): string {
  return PAIRING_CODE_PATH;
}

const cleanupTimer = setInterval(() => {
  cleanupExpiredPairings();
  cleanupExpiredSessions();
}, 60_000);
cleanupTimer.unref?.();
