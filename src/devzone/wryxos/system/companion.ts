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
  exitCode?: number | null;
  stdout?: string;
  stderr?: string;
  error?: string;
  authRequired?: boolean;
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
let reconnectAttempts = 0;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let manualDisconnect = false;
let requestIdCounter = 0;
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

/** Build the loopback WebSocket URL for a companion configuration. */
export function buildCompanionSocketUrl(overrides?: Partial<CompanionConfig>): string {
  const merged = { ...config, ...overrides };
  const protocol = merged.secure ? 'wss:' : 'ws:';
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
      pairingToken = null;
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
          connect().catch(() => {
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

  // Handle welcome message
  if (message.type === 'welcome') {
    updateStatus({
      protocolVersion: message.protocolVersion,
      serverTime: message.serverTime,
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

function sendRequest(request: any, timeout = config.requestTimeout): Promise<any> {
  return new Promise((resolve, reject) => {
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      reject(new Error('Not connected'));
      return;
    }

    const requestId = generateRequestId();
    const requestWithId = { ...request, requestId };

    const timeoutId = setTimeout(() => {
      pendingRequests.delete(requestId);
      reject(new Error('Request timeout'));
    }, timeout);

    pendingRequests.set(requestId, { resolve, reject, timeout: timeoutId });

    ws!.send(JSON.stringify(requestWithId));
  });
}

export async function initializeCompanion(customConfig?: Partial<CompanionConfig>): Promise<void> {
  config = { ...config, ...customConfig };
  // Restart the reconnect budget only when no connection attempt or retry is
  // already active. Repeated initialize() calls while disconnected must not
  // reset the 10-attempt budget forever.
  if (!reconnectTimer && !ws) reconnectAttempts = 0;

  // Try to load saved pairing token
  try {
    const { getConfig: getStorageConfig } = await import('../storage');
    const saved = await getStorageConfig<any>('companion-pairing');
    if (saved?.token) {
      pairingToken = saved.token;
    }
  } catch {
    // Ignore
  }

  await connect();

  // If we have a saved token, attempt to use it
  if (pairingToken) {
    try {
      const response = await sendRequest({
        type: 'validate_token',
        token: pairingToken,
      });
      if (response.success) {
        paired = true;
        updateStatus({ paired: true });
        console.log('[Companion] Restored pairing from saved token');
      } else {
        pairingToken = null;
      }
    } catch {
      pairingToken = null;
    }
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

export async function requestPairing(
  origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173',
): Promise<PairingResult> {
  const userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : 'WryxOS';
  const response = await sendRequest({
    type: 'pairing_request',
    origin,
    timestamp: Date.now(),
    clientInfo: {
      userAgent,
      wryxosVersion: COMPANION_PROTOCOL_VERSION,
    },
  });

  if (response.success && response.token) {
    pairingToken = response.token;
    paired = true;
    updateStatus({ paired: true });

    // Save token
    try {
      const { putConfig } = await import('../storage');
      await putConfig('companion-pairing', {
        token: response.token,
        expiresAt: response.expiresAt,
        savedAt: Date.now(),
      });
    } catch {
      // Ignore
    }
  }

  updateStatus({ paired: response.success });
  return {
    success: Boolean(response.success),
    token: response.token,
    expiresAt: response.expiresAt,
    error: response.error,
  };
}

/** Ensure the client has a valid pairing; pairs with the loopback companion if needed. */
export async function ensurePaired(origin?: string): Promise<PairingResult> {
  if (paired && pairingToken) return { success: true, token: pairingToken };
  if (!ws || ws.readyState !== WebSocket.OPEN) {
    return { success: false, error: 'Companion is not connected' };
  }
  return requestPairing(origin);
}

export async function launchNativeApp(options: LaunchOptions): Promise<LaunchResult> {
  if (!paired || !pairingToken) {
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
  if (!paired || !pairingToken) return null;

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
  if (!paired || !pairingToken) return [];

  const response = await sendRequest({
    type: 'list_apps_request',
    token: pairingToken,
    requestId: generateRequestId(),
  });

  return response.apps || [];
}

export async function terminateNativeApp(pid: number): Promise<boolean> {
  if (!paired || !pairingToken) return false;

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
  if (!paired || !pairingToken) {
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
  if (!paired || !pairingToken) {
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
  if (!paired || !pairingToken) {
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
        if (!ws || ws.readyState !== WebSocket.OPEN) return;
        ws.send(JSON.stringify({ type: 'pty_input', sessionId, data }));
      },
      resize: (cols: number, rows: number) => {
        if (!ws || ws.readyState !== WebSocket.OPEN) return;
        ws.send(JSON.stringify({ type: 'pty_resize', sessionId, cols, rows }));
      },
      close: () => {
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'pty_close', sessionId }));
        }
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
): Promise<LinuxPackageBridgeResponse> {
  const base = { action: request.action, distro: request.distro };
  if (!ws || ws.readyState !== WebSocket.OPEN) {
    return { ...base, ok: false, error: 'Companion is not connected' };
  }
  if (!paired || !pairingToken) {
    return { ...base, ok: false, error: 'Not paired with companion' };
  }
  try {
    const response = await sendRequest(
      {
        type: 'linux_pkg_request',
        token: pairingToken,
        requestId: generateRequestId(),
        distro: request.distro,
        action: request.action,
        packageName: request.packageName,
        query: request.query,
        password: request.password,
      },
      timeoutMs,
    );
    return {
      ...base,
      ok: Boolean(response.ok),
      exitCode: response.exitCode,
      stdout: typeof response.stdout === 'string' ? response.stdout : undefined,
      stderr: typeof response.stderr === 'string' ? response.stderr : undefined,
      error: typeof response.error === 'string' ? response.error : undefined,
      authRequired: response.authRequired === true ? true : undefined,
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
  if (!paired || !pairingToken) {
    return { ...base, ok: false, code: 'not_connected', error: 'Not paired with companion' };
  }
  try {
    const response = await sendRequest(
      {
        type: 'wsl_fs_request',
        token: pairingToken,
        requestId: generateRequestId(),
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
  if (!paired || !pairingToken) {
    return { ...base, ok: false, code: 'not_connected', error: 'Not paired with companion' };
  }
  try {
    const response = await sendRequest(
      {
        type: 'wsl_system_request',
        token: pairingToken,
        requestId: generateRequestId(),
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
  pairingToken = null;
  failAllPending('Disconnected');
  notifyPtyDisconnected();
  updateStatus({ connected: false, paired: false });
}

export function configure(customConfig: Partial<CompanionConfig>): void {
  config = { ...config, ...customConfig };
}
