//! WryxOS Windows Companion Pairing Manager
//!
//! Handles secure pairing between WryxOS browser client and the Windows companion.

import * as crypto from 'crypto';
import { getConfig, validateOrigin } from './config';
import { PairingInfo, PairingRequest, PairingResponse, COMPANION_PROTOCOL_VERSION } from './types';

const pairingStore = new Map<string, PairingInfo>();
const pendingRequests = new Map<string, { resolve: (value: PairingResponse) => void; reject: (error: Error) => void; timeout: NodeJS.Timeout }>();

export function generateToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function generateRequestId(): string {
  return crypto.randomBytes(16).toString('hex');
}

export function handlePairingRequest(request: PairingRequest): PairingResponse {
  const config = getConfig();

  // Validate origin
  if (!validateOrigin(request.origin, config.allowedOrigins)) {
    return {
      type: 'pairing_response',
      success: false,
      error: 'Origin not allowed',
    };
  }

  // Check protocol version
  if (request.clientInfo.wryxosVersion !== COMPANION_PROTOCOL_VERSION) {
    return {
      type: 'pairing_response',
      success: false,
      error: `Protocol version mismatch. Expected ${COMPANION_PROTOCOL_VERSION}, got ${request.clientInfo.wryxosVersion}`,
    };
  }

  // Generate pairing token
  const token = generateToken();
  const now = Date.now();
  const expiresAt = now + config.pairingTokenExpiryMs;

  const pairingInfo: PairingInfo = {
    token,
    origin: request.origin,
    createdAt: now,
    expiresAt,
    attempts: 0,
    confirmed: false,
  };

  pairingStore.set(token, pairingInfo);

  // Auto-expire
  setTimeout(() => {
    pairingStore.delete(token);
  }, config.pairingTokenExpiryMs);

  return {
    type: 'pairing_response',
    success: true,
    token,
    expiresAt,
  };
}

export function validatePairingToken(token: string, origin: string): { valid: boolean; pairingInfo?: PairingInfo; error?: string } {
  const config = getConfig();
  const pairingInfo = pairingStore.get(token);

  if (!pairingInfo) {
    return { valid: false, error: 'Invalid or expired pairing token' };
  }

  if (Date.now() > pairingInfo.expiresAt) {
    pairingStore.delete(token);
    return { valid: false, error: 'Pairing token expired' };
  }

  if (pairingInfo.origin !== origin) {
    return { valid: false, error: 'Origin mismatch' };
  }

  if (pairingInfo.attempts >= config.maxPairingAttempts) {
    pairingStore.delete(token);
    return { valid: false, error: 'Max pairing attempts exceeded' };
  }

  pairingInfo.attempts++;
  pairingStore.set(token, pairingInfo);

  return { valid: true, pairingInfo };
}

export function confirmPairing(token: string): boolean {
  const pairingInfo = pairingStore.get(token);
  if (!pairingInfo) return false;

  pairingInfo.confirmed = true;
  pairingStore.set(token, pairingInfo);
  return true;
}

export function revokePairing(token: string): boolean {
  return pairingStore.delete(token);
}

export function createPendingRequest(requestId: string, timeoutMs = 30000): Promise<PairingResponse> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      pendingRequests.delete(requestId);
      reject(new Error('Pairing request timeout'));
    }, timeoutMs);

    pendingRequests.set(requestId, { resolve, reject, timeout });
  });
}

export function resolvePendingRequest(requestId: string, response: PairingResponse): boolean {
  const pending = pendingRequests.get(requestId);
  if (!pending) return false;

  clearTimeout(pending.timeout);
  pending.resolve(response);
  pendingRequests.delete(requestId);
  return true;
}

export function rejectPendingRequest(requestId: string, error: Error): boolean {
  const pending = pendingRequests.get(requestId);
  if (!pending) return false;

  clearTimeout(pending.timeout);
  pending.reject(error);
  pendingRequests.delete(requestId);
  return true;
}

export function getActivePairings(): PairingInfo[] {
  const now = Date.now();
  return Array.from(pairingStore.values()).filter((p) => p.expiresAt > now);
}

export function cleanupExpiredPairings(): void {
  const now = Date.now();
  for (const [token, info] of pairingStore.entries()) {
    if (info.expiresAt <= now) {
      pairingStore.delete(token);
    }
  }
}

// Cleanup every minute
setInterval(cleanupExpiredPairings, 60000);