//! WryxOS Companion Bridge (WryxBridge client)
//!
//! TypeScript client for communicating with the WryxBridge Windows Companion
//! over a loopback WebSocket. Supports approved-app launching, WSL
//! distribution discovery and real Linux shell sessions (PTY when the
//! companion has `node-pty`, line-oriented stdio otherwise).

export interface CompanionConfig {
  host: string;
  port: number;
  secure: boolean;
  reconnectInterval: number;
  maxReconnectAttempts: number;
  requestTimeout: number;
}

export interface ApprovedApplication {
  id: string;
  name: string;
  description: string;
  executablePath: string;
  args?: string[];
  workingDirectory?: string;
  environment?: Record<string, string>;
  requiresConfirmation: boolean;
  allowedOrigins: string[];
  maxInstances?: number;
  category: 'system' | 'development' | 'media' | 'utility' | 'custom';
  iconPath?: string;
  version?: string;
  publisher?: string;
  hash?: string;
}

export interface NativeProcessInfo {
  pid: number;
  appId: string;
  startTime: number;
  uptime?: number;
  memoryUsage?: number;
}

export interface LaunchOptions {
  appId: string;
  args?: string[];
  env?: Record<string, string>;
  onConfirm?: () => Promise<boolean>;
}

export interface LaunchResult {
  success: boolean;
  pid?: number;
  error?: string;
}

export interface CompanionStatus {
  connected: boolean;
  paired: boolean;
  protocolVersion?: string;
  serverTime?: number;
  lastError?: string;
  deviceId?: string;
  deviceName?: string;
  sessionExpiresAt?: number;
}

export interface WslDistro {
  name: string;
  state: 'running' | 'stopped' | 'installing' | 'unknown';
  version?: number;
  isDefault: boolean;
}

export interface WslListResult {
  available: boolean;
  distros: WslDistro[];
  error?: string;
}

export interface WslProbeResult {
  reachable: boolean;
  distro: string;
  kernel?: string;
  home?: string;
  shell?: string;
  error?: string;
}

export interface LinuxSessionOptions {
  distro: string;
  shell?: 'bash' | 'zsh' | 'sh' | 'fish';
  cols?: number;
  rows?: number;
  onData: (data: string) => void;
  onExit?: (exitCode: number | null, signal?: string | null) => void;
}

export interface LinuxSession {
  sessionId: string;
  distro: string;
  shell: string;
  /** True when the companion attached a real PTY (node-pty); false for pipes. */
  pty: boolean;
  write: (data: string) => void;
  resize: (cols: number, rows: number) => void;
  close: () => void;
}

export type OpenLinuxSessionResult =
  | { ok: true; session: LinuxSession }
  | { ok: false; error: string };

export interface PairingResult {
  success: boolean;
  token?: string;
  expiresAt?: number;
  error?: string;
  /** First step of the two-step pairing flow: a 6-digit code must be confirmed. */
  pending?: boolean;
  requiresApproval?: boolean;
  pairingId?: string;
  deviceId?: string;
  deviceName?: string;
}

export interface LinuxGuiDesktopEntry {
  desktopId: string;
  name: string;
  comment?: string;
  icon?: string;
  exec: string;
  categories?: string[];
  path?: string;
  terminal: boolean;
}

export interface LinuxGuiEnvironmentStatus {
  wslgAvailable: boolean;
  display?: string;
  waylandDisplay?: string;
  gtkLaunchAvailable?: boolean;
  missingDependencies: string[];
}

export interface LinuxGuiLaunchInfo {
  launchId: string;
  desktopId: string;
  packageName?: string;
  name: string;
  status: 'launching' | 'running' | 'exited' | 'failed';
  startedAt: number;
  endedAt?: number;
  pid?: number;
  linuxPid?: number;
  exitCode?: number | null;
  signal?: string | null;
  error?: string;
  missingDependency?: string;
}

export interface WslGuiBridgeRequest {
  distro: string;
  action: 'list' | 'launch' | 'status' | 'stop';
  desktopId?: string;
  packageName?: string;
  launchId?: string;
}

export interface WslGuiBridgeResponse {
  ok: boolean;
  action: 'list' | 'launch' | 'status' | 'stop';
  distro: string;
  entries?: LinuxGuiDesktopEntry[];
  launch?: LinuxGuiLaunchInfo;
  launches?: LinuxGuiLaunchInfo[];
  wslg?: LinuxGuiEnvironmentStatus;
  desktopId?: string;
  launchId?: string;
  error?: string;
  code?: string;
  missingDependency?: string;
}

type StatusListener = (status: CompanionStatus) => void;
type ProcessListener = (process: NativeProcessInfo) => void;

/** Must match `COMPANION_PROTOCOL_VERSION` in companion/windows/src/types.ts. */
export const COMPANION_PROTOCOL_VERSION = '1.1';

export type LinuxPackageAction =
  | 'system_info'
  | 'search'
  | 'info'
  | 'list_installed'
  | 'list_updates'
  | 'install'
  | 'remove'
  | 'upgrade'
  | 'update_index'
  | 'clean_cache'
  | 'storage_info'
  | 'list_sources'
  | 'resolve'
  | 'launch_gui'
  | 'check_sudo';

export interface LinuxPackageBridgeRequest {
  distro: string;
  action: LinuxPackageAction;
  packageName?: string;
  query?: string;
  password?: string;
}

export interface LinuxPackageEnvironment {
  distro: string;
  id: string;
  name: string;
  versionId: string;
  kernel: string;
  aptAvailable: boolean;
  dpkgAvailable: boolean;
  aptVersion?: string;
  flatpakInstalled: boolean;
  wslgAvailable: boolean;
  display?: string;
  waylandDisplay?: string;
}

export interface LinuxPackageInfo {
  name: string;
  version: string;
  description: string;
  section?: string;
  maintainer?: string;
  homepage?: string;
  depends?: string;
  installedSizeKb?: number;
  architecture?: string;
  installed: boolean;
  installedVersion?: string;
}

export interface LinuxStorageInfo {
  diskTotalBytes: number;
  diskUsedBytes: number;
  diskAvailableBytes: number;
  aptCacheBytes: number;
}

export interface LinuxPackageBridgeResponse {
  ok: boolean;
  action: LinuxPackageAction;
  distro: string;
  /** requestId of the operation (use with cancelLinuxPackageRequest). */
  operationRequestId?: string;
  exitCode?: number | null;
  stdout?: string;
  stderr?: string;
  error?: string;
  code?: string;
  cancelled?: boolean;
  authRequired?: boolean;
  launchId?: string;
  launch?: LinuxGuiLaunchInfo;
  environment?: LinuxPackageEnvironment;
  packages?: Array<{ name: string; description: string }>;
  info?: LinuxPackageInfo;
  installedPackages?: Array<{ name: string; version: string; architecture: string; summary: string }>;
  updates?: Array<{ name: string; currentVersion: string; candidateVersion: string }>;
  installed?: boolean;
  installedVersion?: string;
  resolved?: {
    packageName: string;
    installed: boolean;
    executablePath?: string;
    cliCommand?: string;
    desktopFile?: string;
    desktopId?: string;
    guiSupported: boolean;
    wslgAvailable: boolean;
  };
  storage?: LinuxStorageInfo;
  aptSources?: Array<{ file: string; line: string }>;
  desktopId?: string;
}

export const DEFAULT_COMPANION_CONFIG: CompanionConfig = {
  host: '127.0.0.1',
  port: 9443,
  // The companion serves plain ws/http on loopback by default. HTTPS-hosted
  // WryxHub pages must configure TLS on the companion and pass `secure: true`.
  secure: false,
  reconnectInterval: 5000,
  maxReconnectAttempts: 10,
  requestTimeout: 30000,
};

let config: CompanionConfig = { ...DEFAULT_COMPANION_CONFIG };
let ws: WebSocket | null = null;
let paired = false;
let pairingToken: string | null = null;
/** Per-session HMAC key returned once at pairing; persisted for signed requests. */
let hmacKey: string | null = null;
let deviceId: string | undefined;
let deviceName: string | undefined;
let reconnectAttempts = 0;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let manualDisconnect = false;
let requestIdCounter = 0;
const PAIRING_STORAGE_KEY = 'companion-pairing';
const pendingRequests = new Map<
  string,
  {
    resolve: (value: any) => void;
    reject: (error: Error) => void;
    timeout: ReturnType<typeof setTimeout>;
  }
>();
const statusListeners = new Set<StatusListener>();
const processListeners = new Set<ProcessListener>();
const messageListeners = new Set<(message: any) => void>();
const ptyHandlers = new Map<
  string,
  {
    onData: (data: string) => void;
    onExit?: (exitCode: number | null, signal?: string | null) => void;
  }
>();
const earlyPtyOutput = new Map<string, string[]>();
const MAX_EARLY_PTY_SESSIONS = 16;
const MAX_EARLY_PTY_CHUNKS = 64;

let currentStatus: CompanionStatus = { connected: false, paired: false };

function generateRequestId(): string {
  return `${Date.now()}-${++requestIdCounter}`;
}

function hasSession(): boolean {
  return paired && Boolean(pairingToken) && Boolean(hmacKey);
}

function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function bytesToHex(bytes: Uint8Array): string {
  let output = '';
  for (let index = 0; index < bytes.length; index += 1) {
    output += bytes[index].toString(16).padStart(2, '0');
  }
  return output;
}

function generateNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

/** Deterministic JSON (sorted object keys, undefined omitted) — must match companion security.ts. */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map((item) => (item === undefined ? 'null' : stableStringify(item))).join(',')}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, entry]) => entry !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries
    .map(([key, entry]) => `${JSON.stringify(key)}:${stableStringify(entry)}`)
    .join(',')}}`;
}

async function sha256HexClient(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return bytesToHex(new Uint8Array(digest));
}

export async function computeRequestSignatureClient(
  keyBase64: string,
  message: Record<string, unknown>,
  requestId: string,
  timestamp: number,
  nonce: string,
): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    base64ToBytes(keyBase64),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const withoutSignature: Record<string, unknown> = { ...message };
  delete withoutSignature.signature;
  const type = typeof message.type === 'string' ? message.type : '';
  const digest = await sha256HexClient(stableStringify(withoutSignature));
  const canonical = `${type}\n${requestId}\n${timestamp}\n${nonce}\n${digest}`;
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(canonical));
  return bytesToHex(new Uint8Array(signature));
}

async function buildSignedPayload(
  message: Record<string, unknown>,
  requestId: string,
): Promise<Record<string, unknown>> {
  if (!pairingToken || !hmacKey) {
    throw new Error('Companion session key unavailable; pair again');
  }
  const payload: Record<string, unknown> = { ...message, requestId };
  delete payload.signature;
  const timestamp = Date.now();
  const nonce = generateNonce();
  payload.token = pairingToken;
  payload.timestamp = timestamp;
  payload.nonce = nonce;
  payload.signature = await computeRequestSignatureClient(
    hmacKey,
    payload,
    requestId,
    timestamp,
    nonce,
  );
  return payload;
}

async function persistSession(response: any): Promise<void> {
  if (!response || typeof response.token !== 'string' || typeof response.hmacKey !== 'string') return;
  pairingToken = response.token;
  hmacKey = response.hmacKey;
  deviceId = typeof response.deviceId === 'string' ? response.deviceId : deviceId;
  deviceName = typeof response.deviceName === 'string' ? response.deviceName : deviceName;
  const expiresAt = typeof response.expiresAt === 'number' ? response.expiresAt : undefined;
  paired = true;
  updateStatus({
    paired: true,
    deviceId,
    deviceName,
    sessionExpiresAt: expiresAt,
  });
  try {
    const { putConfig } = await import('../storage');
    await putConfig(PAIRING_STORAGE_KEY, {
      token: pairingToken,
      hmacKey,
      expiresAt,
      deviceId,
      deviceName,
      sessionId: typeof response.sessionId === 'string' ? response.sessionId : undefined,
      savedAt: Date.now(),
    });
  } catch {
    // Storage may be unavailable (private browsing); the in-memory session still works.
  }
}

async function clearSession(): Promise<void> {
  pairingToken = null;
  hmacKey = null;
  paired = false;
  updateStatus({ paired: false });
  try {
    const { putConfig } = await import('../storage');
    await putConfig(PAIRING_STORAGE_KEY, {});
  } catch {
    // Ignore storage failures.
  }
}

/** Build the loopback WebSocket URL for a companion configuration. */
export function buildCompanionSocketUrl(overrides?: Partial<CompanionConfig>): string {
  const merged = { ...config, ...overrides };
  const pageHttps =
    typeof window !== 'undefined' && window.location?.protocol === 'https:';
  const protocol = merged.secure || pageHttps ? 'wss:' : 'ws:';
  return `${protocol}//${merged.host}:${merged.port}`;
}

export function getCompanionConfig(): CompanionConfig {
  return { ...config };
}

function emitStatus(): void {
  for (const listener of statusListeners) {
    try {
      listener({ ...currentStatus });
    } catch {
      // Ignore
    }
  }
}

function updateStatus(partial: Partial<CompanionStatus>): void {
  currentStatus = { ...currentStatus, ...partial };
  emitStatus();
}

function clearReconnectTimer(): void {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

function failAllPending(reason: string): void {
  for (const [, pending] of pendingRequests.entries()) {
    clearTimeout(pending.timeout);
    pending.reject(new Error(reason));
  }
  pendingRequests.clear();
}

function notifyPtyDisconnected(): void {
  for (const [, handler] of Array.from(ptyHandlers.entries())) {
    try {
      handler.onExit?.(null, 'disconnected');
    } catch {
      // Ignore listener errors.
    }
  }
  ptyHandlers.clear();
  earlyPtyOutput.clear();
}

function connect(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (ws?.readyState === WebSocket.OPEN) {
      resolve();
      return;
    }
    if (ws?.readyState === WebSocket.CONNECTING) {
      resolve();
      return;
    }

    clearReconnectTimer();
    manualDisconnect = false;
    const pageHttps =
      typeof window !== 'undefined' && window.location?.protocol === 'https:';
    if (pageHttps && !config.secure) {
      reject(
        new Error(
          'HTTPS-hosted WryxHub requires a TLS-enabled companion (set secure: true and configure companion TLS certificates)',
        ),
      );
      return;
    }
    const url = buildCompanionSocketUrl();
    console.log(`[Companion] Connecting to ${url}...`);

    ws = new WebSocket(url);
    const socket = ws;
    let settled = false;

    const connectionTimeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        socket.close();
      } catch {
        // Ignore.
      }
      reject(new Error('Connection timeout'));
    }, 10000);

    socket.onopen = () => {
      clearTimeout(connectionTimeout);
      if (!settled) {
        settled = true;
        resolve();
      }
      console.log('[Companion] Connected');
      updateStatus({ connected: true, lastError: undefined });
      reconnectAttempts = 0;
    };

    socket.onclose = (event) => {
      clearTimeout(connectionTimeout);
      if (ws !== socket) {
        // Stale socket from a superseded attempt or disconnect(); the newer
        // attempt or disconnect() owns the connection state.
        return;
      }
      if (!settled) {
        settled = true;
        reject(new Error(`Connection failed (code: ${event.code})`));
      }
      console.log(`[Companion] Disconnected (code: ${event.code}, reason: ${event.reason})`);
      ws = null;
      updateStatus({ connected: false, paired: false });
      paired = false;
      // Keep the saved session token/key for re-authentication on reconnect.
      failAllPending('Connection closed');
      notifyPtyDisconnected();

      if (manualDisconnect) return;

      // Attempt reconnect
      if (reconnectAttempts < config.maxReconnectAttempts) {
        reconnectAttempts++;
        console.log(
          `[Companion] Reconnecting in ${config.reconnectInterval}ms (attempt ${reconnectAttempts}/${config.maxReconnectAttempts})...`,
        );
        reconnectTimer = setTimeout(() => {
          reconnectTimer = null;
          connect()
            .then(() => restoreSession())
            .catch(() => {
              // Reconnect will be retried by onclose
            });
        }, config.reconnectInterval);
      } else {
        console.error('[Companion] Max reconnect attempts reached');
        updateStatus({ lastError: 'Max reconnect attempts reached' });
      }
    };

    socket.onerror = () => {
      if (ws !== socket) return;
      updateStatus({ lastError: 'WebSocket error' });
    };

    socket.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data);
        handleMessage(message);
      } catch (error) {
        console.error('[Companion] Failed to parse message:', error);
      }
    };
  });
}

function handleMessage(message: any): void {
  if (!message || typeof message !== 'object') return;

  for (const listener of messageListeners) {
    try {
      listener(message);
    } catch {
      // Listener failures must never break protocol handling.
    }
  }

  // Handle welcome message
  if (message.type === 'welcome') {
    updateStatus({
      protocolVersion: message.protocolVersion,
      serverTime: message.serverTime,
      ...(typeof message.deviceId === 'string' ? { deviceId: message.deviceId } : {}),
      ...(typeof message.deviceName === 'string' ? { deviceName: message.deviceName } : {}),
    });
    if (message.protocolVersion && message.protocolVersion !== COMPANION_PROTOCOL_VERSION) {
      updateStatus({
        lastError: `Protocol mismatch: companion ${message.protocolVersion}, client ${COMPANION_PROTOCOL_VERSION}`,
      });
    }
    return;
  }

  // Handle responses to pending requests
  if (message.requestId && pendingRequests.has(message.requestId)) {
    const pending = pendingRequests.get(message.requestId)!;
    clearTimeout(pending.timeout);
    pendingRequests.delete(message.requestId);

    if (message.type === 'error_response') {
      pending.reject(new Error(message.error));
    } else {
      pending.resolve(message);
    }
    return;
  }

  // Handle async notifications
  switch (message.type) {
    case 'pty_output': {
      const handler = ptyHandlers.get(message.sessionId);
      if (handler) {
        try {
          handler.onData(String(message.data ?? ''));
        } catch {
          // Ignore listener errors.
        }
      } else {
        const chunks = earlyPtyOutput.get(message.sessionId) ?? [];
        if (chunks.length < MAX_EARLY_PTY_CHUNKS) {
          chunks.push(String(message.data ?? ''));
        }
        earlyPtyOutput.set(message.sessionId, chunks);
        if (earlyPtyOutput.size > MAX_EARLY_PTY_SESSIONS) {
          const oldest = earlyPtyOutput.keys().next().value;
          if (oldest !== undefined) earlyPtyOutput.delete(oldest);
        }
      }
      break;
    }
    case 'pty_exit': {
      const handler = ptyHandlers.get(message.sessionId);
      ptyHandlers.delete(message.sessionId);
      earlyPtyOutput.delete(message.sessionId);
      if (handler) {
        try {
          handler.onExit?.(message.exitCode ?? null, message.signal ?? null);
        } catch {
          // Ignore listener errors.
        }
      }
      break;
    }
    case 'process_status':
      for (const listener of processListeners) {
        try {
          listener(message.process);
        } catch {
          // Ignore
        }
      }
      break;
    case 'pairing_required':
      updateStatus({ paired: false });
      break;
    default:
      console.debug('[Companion] Unhandled message type:', message.type);
  }
}

async function sendRequest(
  request: Record<string, unknown>,
  timeout = config.requestTimeout,
  explicitRequestId?: string,
): Promise<any> {
  if (!ws || ws.readyState !== WebSocket.OPEN) {
    throw new Error('Not connected');
  }

  const requestId = explicitRequestId ?? generateRequestId();
  const type = typeof request.type === 'string' ? request.type : '';
  const requiresAuth = type !== 'pairing_request' && type !== 'pairing_confirm' && type !== 'ping';
  let payload: Record<string, unknown>;
  if (requiresAuth) {
    payload = await buildSignedPayload(request, requestId);
  } else {
    payload = { ...request, requestId };
  }

  if (!ws || ws.readyState !== WebSocket.OPEN) {
    throw new Error('Not connected');
  }

  return new Promise((resolve, reject) => {
    const timeoutId = setTimeout(() => {
      pendingRequests.delete(requestId);
      reject(new Error('Request timeout'));
    }, timeout);

    pendingRequests.set(requestId, { resolve, reject, timeout: timeoutId });

    try {
      ws!.send(JSON.stringify(payload));
    } catch (error) {
      clearTimeout(timeoutId);
      pendingRequests.delete(requestId);
      reject(error instanceof Error ? error : new Error(String(error)));
    }
  });
}

/** Send an authenticated request and resolve with the companion response. */
export async function sendCompanionRequest(
  request: Record<string, unknown>,
  timeoutMs = config.requestTimeout,
): Promise<any> {
  return sendRequest(request, timeoutMs);
}

/** Subscribe to every message received from the companion (notifications + responses). */
export function onCompanionMessage(listener: (message: any) => void): () => void {
  messageListeners.add(listener);
  return () => messageListeners.delete(listener);
}

/** Send a signed one-way message (PTY input/resize/close, transfer chunks). */
export async function sendSignedNotification(message: Record<string, unknown>): Promise<boolean> {
  if (!ws || ws.readyState !== WebSocket.OPEN || !hasSession()) return false;
  try {
    const payload = await buildSignedPayload(message, generateRequestId());
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

async function restoreSession(): Promise<boolean> {
  if (!pairingToken || !hmacKey) return false;
  if (!ws || ws.readyState !== WebSocket.OPEN) return false;
  try {
    const response = await sendRequest({ type: 'validate_token', token: pairingToken }, 8000);
    if (response?.success) {
      paired = true;
      if (typeof response.deviceId === 'string') deviceId = response.deviceId;
      updateStatus({
        paired: true,
        deviceId,
        deviceName,
        sessionExpiresAt:
          typeof response.expiresAt === 'number' ? response.expiresAt : currentStatus.sessionExpiresAt,
      });
      console.log('[Companion] Restored pairing session');
      return true;
    }
    await clearSession();
    updateStatus({ lastError: typeof response?.error === 'string' ? response.error : 'Pairing session rejected' });
    return false;
  } catch (error) {
    paired = false;
    updateStatus({
      paired: false,
      lastError: error instanceof Error ? error.message : String(error),
    });
    return false;
  }
}

export async function initializeCompanion(customConfig?: Partial<CompanionConfig>): Promise<void> {
  config = { ...config, ...customConfig };
  // Restart the reconnect budget only when no connection attempt or retry is
  // already active. Repeated initialize() calls while disconnected must not
  // reset the 10-attempt budget forever.
  if (!reconnectTimer && !ws) reconnectAttempts = 0;

  // Try to load saved pairing session (token + per-session HMAC key).
  try {
    const { getConfig: getStorageConfig } = await import('../storage');
    const saved = await getStorageConfig<any>(PAIRING_STORAGE_KEY);
    if (saved?.token && saved?.hmacKey) {
      pairingToken = String(saved.token);
      hmacKey = String(saved.hmacKey);
      if (typeof saved.deviceId === 'string') deviceId = saved.deviceId;
      if (typeof saved.deviceName === 'string') deviceName = saved.deviceName;
    } else {
      pairingToken = null;
      hmacKey = null;
    }
  } catch {
    // Ignore
  }

  await connect();

  if (pairingToken && hmacKey) {
    await restoreSession();
  } else {
    updateStatus({ paired: false });
  }
}

/**
 * Explicit user-initiated reconnect (Settings → System → Retry connection).
 * Supersedes any in-flight socket or scheduled retry and resets the budget.
 */
export async function retryCompanionConnection(
  customConfig?: Partial<CompanionConfig>,
): Promise<void> {
  config = { ...config, ...customConfig };
  clearReconnectTimer();
  reconnectAttempts = 0;
  const stale = ws;
  ws = null;
  if (stale) {
    try {
      stale.close();
    } catch {
      // Socket may already be closed.
    }
  }
  paired = false;
  failAllPending('Reconnecting');
  notifyPtyDisconnected();
  updateStatus({ connected: false, paired: false, lastError: undefined });
  await initializeCompanion();
}

function pairingResultFromResponse(response: any, fallbackError: string): PairingResult {
  if (response?.success && response.token && response.hmacKey) {
    return {
      success: true,
      token: response.token,
      expiresAt: response.expiresAt,
      deviceId: deviceId,
      deviceName: deviceName,
    };
  }
  const pending = Boolean(response?.pending || response?.requiresApproval);
  return {
    success: false,
    pending,
    requiresApproval: pending,
    pairingId: typeof response?.pairingId === 'string' ? response.pairingId : undefined,
    expiresAt: typeof response?.expiresAt === 'number' ? response.expiresAt : undefined,
    error: typeof response?.error === 'string' ? response.error : fallbackError,
  };
}

function pairingOrigin(origin?: string): string {
  if (origin) return origin;
  return typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173';
}

function pairingClientInfo(): { userAgent: string; wryxosVersion: string } {
  return {
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'WryxOS',
    wryxosVersion: COMPANION_PROTOCOL_VERSION,
  };
}

/**
 * Step 1 of pairing: asks the companion to begin pairing. The companion prints
 * a 6-digit one-time code in its console / `~/.wryxos/pairing-code.txt`; the
 * browser never receives the code. Call `confirmPairing(pairingId, code)`
 * with the code displayed on the Windows companion to finish pairing.
 */
export async function requestPairing(origin?: string): Promise<PairingResult> {
  // Reuse an existing valid session when available.
  if (hasSession()) {
    return { success: true, token: pairingToken ?? undefined, deviceId, deviceName };
  }
  if (pairingToken && hmacKey && ws && ws.readyState === WebSocket.OPEN) {
    const restored = await restoreSession();
    if (restored) return { success: true, token: pairingToken ?? undefined, deviceId, deviceName };
  }

  const response = await sendRequest({
    type: 'pairing_request',
    origin: pairingOrigin(origin),
    timestamp: Date.now(),
    clientInfo: pairingClientInfo(),
  });

  if (response?.success && response.token) {
    await persistSession(response);
  } else {
    paired = false;
    updateStatus({ paired: false });
  }
  return pairingResultFromResponse(response, 'Pairing failed');
}

/** Step 2 of pairing: confirm the pending pairing with the displayed 6-digit code. */
export async function confirmPairing(
  pairingId: string,
  code: string,
  origin?: string,
): Promise<PairingResult> {
  const response = await sendRequest({
    type: 'pairing_confirm',
    pairingId,
    code,
    origin: pairingOrigin(origin),
    clientInfo: pairingClientInfo(),
  });
  if (response?.success && response.token) {
    await persistSession(response);
    return pairingResultFromResponse(response, 'Pairing failed');
  }
  paired = false;
  updateStatus({ paired: false });
  return pairingResultFromResponse(response, 'Pairing failed');
}

/** Revoke the current paired session on the companion and forget it locally. */
export async function revokeCompanionSession(): Promise<boolean> {
  try {
    if (ws && ws.readyState === WebSocket.OPEN && hasSession()) {
      const response = await sendRequest({ type: 'session_revoke' }, 8000);
      await clearSession();
      return Boolean(response?.success);
    }
  } catch {
    // Fall through to local cleanup.
  }
  await clearSession();
  return false;
}

/** Ensure the client has a valid pairing; starts pairing approval when needed. */
export async function ensurePaired(origin?: string): Promise<PairingResult> {
  if (hasSession()) return { success: true, token: pairingToken ?? undefined, deviceId, deviceName };
  if (!ws || ws.readyState !== WebSocket.OPEN) {
    return { success: false, error: 'Companion is not connected' };
  }
  return requestPairing(origin);
}

export async function launchNativeApp(options: LaunchOptions): Promise<LaunchResult> {
  if (!hasSession()) {
    return { success: false, error: 'Not paired with companion' };
  }

  // Show confirmation if required
  if (options.onConfirm) {
    const confirmed = await options.onConfirm();
    if (!confirmed) {
      return { success: false, error: 'User cancelled' };
    }
  }

  const response = await sendRequest({
    type: 'launch_request',
    token: pairingToken,
    appId: options.appId,
    args: options.args,
    env: options.env,
    requestId: generateRequestId(),
    timestamp: Date.now(),
  });

  return {
    success: response.success,
    pid: response.pid,
    error: response.error,
  };
}

export async function getAppStatus(appId: string): Promise<NativeProcessInfo | null> {
  if (!hasSession()) return null;

  const response = await sendRequest({
    type: 'status_request',
    token: pairingToken,
    appId,
    requestId: generateRequestId(),
  });

  if (response.running) {
    return {
      pid: response.pid!,
      appId,
      startTime: Date.now() - (response.uptime || 0),
      uptime: response.uptime,
      memoryUsage: response.memoryUsage,
    };
  }
  return null;
}

export async function listApprovedApps(): Promise<ApprovedApplication[]> {
  if (!hasSession()) return [];

  const response = await sendRequest({
    type: 'list_apps_request',
    token: pairingToken,
    requestId: generateRequestId(),
  });

  return response.apps || [];
}

export async function terminateNativeApp(pid: number): Promise<boolean> {
  if (!hasSession()) return false;

  const response = await sendRequest({
    type: 'terminate_request',
    token: pairingToken,
    pid,
    requestId: generateRequestId(),
  });

  return response.success;
}

/** List WSL distributions installed on the Windows host. */
export async function listWslDistros(): Promise<WslListResult> {
  if (!ws || ws.readyState !== WebSocket.OPEN) {
    return { available: false, distros: [], error: 'Companion is not connected' };
  }
  if (!hasSession()) {
    return { available: false, distros: [], error: 'Not paired with companion' };
  }

  try {
    const response = await sendRequest({
      type: 'wsl_list_request',
      token: pairingToken,
      requestId: generateRequestId(),
    });
    return {
      available: Boolean(response.available),
      distros: Array.isArray(response.distros) ? response.distros : [],
      error: response.error,
    };
  } catch (error) {
    return {
      available: false,
      distros: [],
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/** Probe a WSL distribution for kernel/home/shell details. */
export async function probeWslDistro(distro: string): Promise<WslProbeResult> {
  if (!ws || ws.readyState !== WebSocket.OPEN) {
    return { reachable: false, distro, error: 'Companion is not connected' };
  }
  if (!hasSession()) {
    return { reachable: false, distro, error: 'Not paired with companion' };
  }

  try {
    const response = await sendRequest({
      type: 'wsl_probe_request',
      token: pairingToken,
      requestId: generateRequestId(),
      distro,
    });
    return {
      reachable: Boolean(response.reachable),
      distro: response.distro ?? distro,
      kernel: response.kernel,
      home: response.home,
      shell: response.shell,
      error: response.error,
    };
  } catch (error) {
    return {
      reachable: false,
      distro,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Open a real shell session inside a WSL distribution through the companion.
 * Output arrives via `onData`; the companion reports whether a PTY was used.
 */
export async function openLinuxSession(
  options: LinuxSessionOptions,
): Promise<OpenLinuxSessionResult> {
  if (!ws || ws.readyState !== WebSocket.OPEN) {
    return { ok: false, error: 'Companion is not connected' };
  }
  if (!hasSession()) {
    return { ok: false, error: 'Not paired with companion' };
  }

  try {
    const response = await sendRequest({
      type: 'pty_open_request',
      token: pairingToken,
      requestId: generateRequestId(),
      distro: options.distro,
      shell: options.shell,
      cols: options.cols,
      rows: options.rows,
    });
    if (!response.success || !response.sessionId) {
      return { ok: false, error: response.error ?? 'Failed to open Linux session' };
    }

    const sessionId = String(response.sessionId);
    const handler = { onData: options.onData, onExit: options.onExit };
    ptyHandlers.set(sessionId, handler);

    // Flush any output that raced ahead of the open response.
    const early = earlyPtyOutput.get(sessionId);
    if (early) {
      earlyPtyOutput.delete(sessionId);
      for (const chunk of early) {
        try {
          handler.onData(chunk);
        } catch {
          // Ignore listener errors.
        }
      }
    }

    const session: LinuxSession = {
      sessionId,
      distro: response.distro ?? options.distro,
      shell: response.shell ?? options.shell ?? 'bash',
      pty: Boolean(response.pty),
      write: (data: string) => {
        void sendSignedNotification({ type: 'pty_input', sessionId, data });
      },
      resize: (cols: number, rows: number) => {
        void sendSignedNotification({ type: 'pty_resize', sessionId, cols, rows });
      },
      close: () => {
        void sendSignedNotification({ type: 'pty_close', sessionId });
        ptyHandlers.delete(sessionId);
        earlyPtyOutput.delete(sessionId);
      },
    };
    return { ok: true, session };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

/**
 * Send one allowlisted Linux package operation through WryxBridge. Only called
 * by the dedicated linuxPackages service, which validates names and queries
 * before reaching this transport. Passwords are forwarded once and never stored.
 */
export async function sendLinuxPackageRequest(
  request: LinuxPackageBridgeRequest,
  timeoutMs = 30000,
  options: { signal?: AbortSignal } = {},
): Promise<LinuxPackageBridgeResponse> {
  const operationRequestId = generateRequestId();
  const base = { action: request.action, distro: request.distro, operationRequestId };
  if (options.signal?.aborted) {
    return { ...base, ok: false, error: 'Operation cancelled', cancelled: true, code: 'cancelled' };
  }
  if (!ws || ws.readyState !== WebSocket.OPEN) {
    return { ...base, ok: false, error: 'Companion is not connected' };
  }
  if (!hasSession()) {
    return { ...base, ok: false, error: 'Not paired with companion' };
  }
  let cancelSent = false;
  const onAbort = (): void => {
    if (cancelSent) return;
    cancelSent = true;
    void cancelLinuxPackageRequest(operationRequestId, request.distro).catch(() => undefined);
  };
  options.signal?.addEventListener('abort', onAbort, { once: true });
  try {
    const response = await sendRequest(
      {
        type: 'linux_pkg_request',
        distro: request.distro,
        action: request.action,
        packageName: request.packageName,
        query: request.query,
        password: request.password,
      },
      timeoutMs,
      operationRequestId,
    );
    return {
      ...base,
      ok: Boolean(response.ok),
      exitCode: response.exitCode,
      stdout: typeof response.stdout === 'string' ? response.stdout : undefined,
      stderr: typeof response.stderr === 'string' ? response.stderr : undefined,
      error: typeof response.error === 'string' ? response.error : undefined,
      code: typeof response.code === 'string' ? response.code : undefined,
      cancelled: response.cancelled === true ? true : undefined,
      authRequired: response.authRequired === true ? true : undefined,
      launchId: typeof response.launchId === 'string' ? response.launchId : undefined,
      launch: response.launch && typeof response.launch === 'object' ? response.launch : undefined,
      environment: response.environment,
      packages: Array.isArray(response.packages) ? response.packages : undefined,
      info: response.info,
      installedPackages: Array.isArray(response.installedPackages) ? response.installedPackages : undefined,
      updates: Array.isArray(response.updates) ? response.updates : undefined,
      installed: typeof response.installed === 'boolean' ? response.installed : undefined,
      installedVersion: typeof response.installedVersion === 'string' ? response.installedVersion : undefined,
      resolved: response.resolved,
      storage: response.storage,
      aptSources: Array.isArray(response.aptSources)
        ? response.aptSources
            .filter(
              (item: any) =>
                item && typeof item.file === 'string' && typeof item.line === 'string',
            )
            .slice(0, 200)
            .map((item: any) => ({
              file: item.file.slice(0, 300),
              line: item.line.slice(0, 500),
            }))
        : undefined,
      desktopId: typeof response.desktopId === 'string' ? response.desktopId : undefined,
    };
  } catch (error) {
    return {
      ...base,
      ok: false,
      error: error instanceof Error ? error.message : String(error),
      ...(cancelSent ? { cancelled: true, code: 'cancelled' } : {}),
    };
  } finally {
    options.signal?.removeEventListener('abort', onAbort);
  }
}

export interface LinuxPkgCancelResult {
  ok: boolean;
  cancelled: boolean;
  operationRequestId?: string;
  error?: string;
}

/** Cancel an in-flight APT/package operation by the operationRequestId returned from sendLinuxPackageRequest. */
export async function cancelLinuxPackageRequest(
  operationRequestId: string,
  distro = '',
): Promise<LinuxPkgCancelResult> {
  if (!ws || ws.readyState !== WebSocket.OPEN) {
    return { ok: false, cancelled: false, operationRequestId, error: 'Companion is not connected' };
  }
  if (!hasSession()) {
    return { ok: false, cancelled: false, operationRequestId, error: 'Not paired with companion' };
  }
  try {
    const response = await sendRequest(
      { type: 'linux_pkg_cancel', distro, operationRequestId },
      15000,
    );
    return {
      ok: Boolean(response.ok),
      cancelled: Boolean(response.cancelled),
      operationRequestId:
        typeof response.operationRequestId === 'string' ? response.operationRequestId : operationRequestId,
      error: typeof response.error === 'string' ? response.error : undefined,
    };
  } catch (error) {
    return {
      ok: false,
      cancelled: false,
      operationRequestId,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/** Send a WSLg desktop-entry lifecycle request (list / launch / status / stop). */
export async function sendWslGuiRequest(
  request: WslGuiBridgeRequest,
  timeoutMs = 30000,
): Promise<WslGuiBridgeResponse> {
  const base = { action: request.action, distro: request.distro } as Pick<
    WslGuiBridgeResponse,
    'action' | 'distro'
  >;
  if (!ws || ws.readyState !== WebSocket.OPEN) {
    return { ...base, ok: false, error: 'Companion is not connected', code: 'not_connected' };
  }
  if (!hasSession()) {
    return { ...base, ok: false, error: 'Not paired with companion', code: 'not_connected' };
  }
  try {
    const response = await sendRequest(
      {
        type: 'wsl_gui_request',
        distro: request.distro,
        action: request.action,
        desktopId: request.desktopId,
        packageName: request.packageName,
        launchId: request.launchId,
      },
      timeoutMs,
    );
    return {
      ...base,
      ok: Boolean(response.ok),
      entries: Array.isArray(response.entries) ? response.entries : undefined,
      launch: response.launch && typeof response.launch === 'object' ? response.launch : undefined,
      launches: Array.isArray(response.launches) ? response.launches : undefined,
      wslg: response.wslg && typeof response.wslg === 'object' ? response.wslg : undefined,
      desktopId: typeof response.desktopId === 'string' ? response.desktopId : undefined,
      launchId: typeof response.launchId === 'string' ? response.launchId : undefined,
      error: typeof response.error === 'string' ? response.error : undefined,
      code: typeof response.code === 'string' ? response.code : undefined,
    };
  } catch (error) {
    return {
      ...base,
      ok: false,
      error: error instanceof Error ? error.message : String(error),
      code: 'failed',
    };
  }
}

export type LinuxFsAction =
  | 'list'
  | 'stat'
  | 'read'
  | 'write'
  | 'mkdir'
  | 'delete'
  | 'rename'
  | 'copy'
  | 'exists';

export interface LinuxFsBridgeRequest {
  distro: string;
  action: LinuxFsAction;
  path: string;
  destination?: string;
  content?: string;
}

export interface LinuxFsBridgeEntry {
  name: string;
  path: string;
  kind: 'file' | 'directory' | 'symlink' | 'other';
  size: number;
  mtime: number;
}

export interface LinuxFsBridgeResponse {
  ok: boolean;
  action: LinuxFsAction;
  distro: string;
  error?: string;
  code?: string;
  entries?: LinuxFsBridgeEntry[];
  stat?: LinuxFsBridgeEntry & { mode?: string; owner?: string; group?: string };
  content?: string;
  exists?: boolean;
}

export type LinuxSystemAction = 'system_info' | 'processes' | 'kill';

export interface LinuxSystemBridgeRequest {
  distro: string;
  action: LinuxSystemAction;
  pid?: number;
}

export interface LinuxSystemBridgeResponse {
  ok: boolean;
  action: LinuxSystemAction;
  distro: string;
  error?: string;
  code?: string;
  system?: Record<string, unknown>;
  processes?: Array<Record<string, unknown>>;
  killedPid?: number;
}

/**
 * Send an allowlisted WSL filesystem operation through WryxBridge. The bridge
 * validates paths on the companion side and passes them as positional
 * arguments to a fixed script (never interpolated into a shell string).
 */
export async function sendLinuxFsRequest(
  request: LinuxFsBridgeRequest,
  timeoutMs = 30000,
): Promise<LinuxFsBridgeResponse> {
  const base = { action: request.action, distro: request.distro };
  if (!ws || ws.readyState !== WebSocket.OPEN) {
    return { ...base, ok: false, code: 'not_connected', error: 'Companion is not connected' };
  }
  if (!hasSession()) {
    return { ...base, ok: false, code: 'not_connected', error: 'Not paired with companion' };
  }
  try {
    const response = await sendRequest(
      {
        type: 'wsl_fs_request',
        distro: request.distro,
        action: request.action,
        path: request.path,
        destination: request.destination,
        content: request.content,
      },
      timeoutMs,
    );
    return {
      ...base,
      ok: Boolean(response.ok),
      error: typeof response.error === 'string' ? response.error : undefined,
      code: typeof response.code === 'string' ? response.code : undefined,
      entries: Array.isArray(response.entries) ? response.entries : undefined,
      stat: response.stat && typeof response.stat === 'object' ? response.stat : undefined,
      content: typeof response.content === 'string' ? response.content : undefined,
      exists: typeof response.exists === 'boolean' ? response.exists : undefined,
    };
  } catch (error) {
    return {
      ...base,
      ok: false,
      code: 'failed',
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/** Send an allowlisted WSL process/system-info request through WryxBridge. */
export async function sendLinuxSystemRequest(
  request: LinuxSystemBridgeRequest,
  timeoutMs = 30000,
): Promise<LinuxSystemBridgeResponse> {
  const base = { action: request.action, distro: request.distro };
  if (!ws || ws.readyState !== WebSocket.OPEN) {
    return { ...base, ok: false, code: 'not_connected', error: 'Companion is not connected' };
  }
  if (!hasSession()) {
    return { ...base, ok: false, code: 'not_connected', error: 'Not paired with companion' };
  }
  try {
    const response = await sendRequest(
      {
        type: 'wsl_system_request',
        distro: request.distro,
        action: request.action,
        pid: request.pid,
      },
      timeoutMs,
    );
    return {
      ...base,
      ok: Boolean(response.ok),
      error: typeof response.error === 'string' ? response.error : undefined,
      code: typeof response.code === 'string' ? response.code : undefined,
      system: response.system && typeof response.system === 'object' ? response.system : undefined,
      processes: Array.isArray(response.processes) ? response.processes : undefined,
      killedPid: typeof response.killedPid === 'number' ? response.killedPid : undefined,
    };
  } catch (error) {
    return {
      ...base,
      ok: false,
      code: 'failed',
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

export function onStatusChange(listener: StatusListener): () => void {
  statusListeners.add(listener);
  listener(currentStatus); // Emit current status immediately
  return () => statusListeners.delete(listener);
}

export function onProcessUpdate(listener: ProcessListener): () => void {
  processListeners.add(listener);
  return () => processListeners.delete(listener);
}

export function getStatus(): CompanionStatus {
  return { ...currentStatus };
}

export function isConnected(): boolean {
  return currentStatus.connected;
}

export function isPaired(): boolean {
  return currentStatus.paired;
}

export async function disconnect(): Promise<void> {
  manualDisconnect = true;
  clearReconnectTimer();
  if (ws) {
    const socket = ws;
    ws = null;
    try {
      socket.close(1000, 'Client disconnect');
    } catch {
      // Socket may already be closed.
    }
  }
  paired = false;
  // Saved session credentials stay available for the next explicit reconnect;
  // use revokeCompanionSession() to permanently drop them.
  failAllPending('Disconnected');
  notifyPtyDisconnected();
  updateStatus({ connected: false, paired: false });
}

export function configure(customConfig: Partial<CompanionConfig>): void {
  config = { ...config, ...customConfig };
}
