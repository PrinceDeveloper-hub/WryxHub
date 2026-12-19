//! WryxBridge (WryxOS Windows Companion) Types
//!
//! Shared type definitions for the WryxBridge protocol.

export interface CompanionConfig {
  port: number;
  host: string;
  allowedOrigins: string[];
  pairingTokenExpiryMs: number;
  maxPairingAttempts: number;
  approvedAppsPath: string;
  logLevel: 'debug' | 'info' | 'warn' | 'error';
  /** Optional TLS certificate/key paths. When both are set the server serves https/wss. */
  tlsCertPath?: string;
  tlsKeyPath?: string;
  /** Allow WSL discovery and shell sessions (Linux Integration). */
  wslEnabled?: boolean;
  maxPtySessions?: number;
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
  hash?: string; // SHA256 of executable for verification
}

export interface PairingRequest {
  type: 'pairing_request';
  origin: string;
  timestamp: number;
  clientInfo: {
    userAgent: string;
    wryxosVersion: string;
  };
}

export interface PairingResponse {
  type: 'pairing_response';
  requestId?: string;
  success: boolean;
  token?: string;
  expiresAt?: number;
  error?: string;
}

export interface ValidateTokenRequest {
  type: 'validate_token';
  token: string;
  requestId?: string;
}

export interface ValidateTokenResponse {
  type: 'validate_token_response';
  requestId?: string;
  success: boolean;
  error?: string;
}

export interface LaunchRequest {
  type: 'launch_request';
  token: string;
  appId: string;
  args?: string[];
  env?: Record<string, string>;
  requestId: string;
  timestamp: number;
}

export interface LaunchResponse {
  type: 'launch_response';
  requestId: string;
  success: boolean;
  pid?: number;
  error?: string;
}

export interface StatusRequest {
  type: 'status_request';
  token: string;
  appId?: string;
  requestId: string;
}

export interface StatusResponse {
  type: 'status_response';
  requestId: string;
  running: boolean;
  pid?: number;
  uptime?: number;
  memoryUsage?: number;
  error?: string;
}

export interface ListAppsRequest {
  type: 'list_apps_request';
  token: string;
  requestId: string;
}

export interface ListAppsResponse {
  type: 'list_apps_response';
  requestId: string;
  apps: ApprovedApplication[];
}

export interface WslDistro {
  name: string;
  state: 'running' | 'stopped' | 'installing' | 'unknown';
  version?: number;
  isDefault: boolean;
}

export interface WslListRequest {
  type: 'wsl_list_request';
  token: string;
  requestId: string;
}

export interface WslListResponse {
  type: 'wsl_list_response';
  requestId: string;
  available: boolean;
  distros: WslDistro[];
  error?: string;
}

export interface WslProbeRequest {
  type: 'wsl_probe_request';
  token: string;
  requestId: string;
  distro: string;
}

export interface WslProbeResponse {
  type: 'wsl_probe_response';
  requestId: string;
  reachable: boolean;
  distro: string;
  kernel?: string;
  home?: string;
  shell?: string;
  error?: string;
}

export interface PtyOpenRequest {
  type: 'pty_open_request';
  token: string;
  requestId: string;
  distro: string;
  shell?: string;
  cols?: number;
  rows?: number;
}

export interface PtyOpenResponse {
  type: 'pty_open_response';
  requestId: string;
  success: boolean;
  sessionId?: string;
  distro?: string;
  shell?: string;
  pty?: boolean;
  error?: string;
}

export interface PtyInputMessage {
  type: 'pty_input';
  sessionId: string;
  data: string;
  requestId?: string;
}

export interface PtyResizeMessage {
  type: 'pty_resize';
  sessionId: string;
  cols: number;
  rows: number;
  requestId?: string;
}

export interface PtyCloseMessage {
  type: 'pty_close';
  sessionId: string;
  requestId?: string;
}

export interface PtyOutputNotification {
  type: 'pty_output';
  sessionId: string;
  data: string;
}

export interface PtyExitNotification {
  type: 'pty_exit';
  sessionId: string;
  exitCode: number | null;
  signal?: string | null;
}

export interface ErrorResponse {
  type: 'error_response';
  requestId: string;
  error: string;
}

export interface WelcomeMessage {
  type: 'welcome';
  protocolVersion: string;
  serverTime: number;
  service: 'wryxbridge';
}

export interface PairingInfo {
  token: string;
  origin: string;
  createdAt: number;
  expiresAt: number;
  attempts: number;
  confirmed: boolean;
}

export type WslFsAction =
  | 'list'
  | 'stat'
  | 'read'
  | 'write'
  | 'mkdir'
  | 'delete'
  | 'rename'
  | 'copy'
  | 'exists';

export interface WslFsRequest {
  type: 'wsl_fs_request';
  token: string;
  requestId: string;
  distro: string;
  action: WslFsAction;
  path: string;
  destination?: string;
  content?: string;
}

export interface WslFsEntryMessage {
  name: string;
  path: string;
  kind: 'file' | 'directory' | 'symlink' | 'other';
  size: number;
  mtime: number;
}

export interface WslFsResponse {
  type: 'wsl_fs_response';
  requestId: string;
  ok: boolean;
  action: WslFsAction;
  distro: string;
  error?: string;
  code?: string;
  entries?: WslFsEntryMessage[];
  stat?: WslFsEntryMessage & { mode?: string; owner?: string; group?: string };
  content?: string;
  exists?: boolean;
}

export type WslSystemAction = 'system_info' | 'processes' | 'kill';

export interface WslSystemRequest {
  type: 'wsl_system_request';
  token: string;
  requestId: string;
  distro: string;
  action: WslSystemAction;
  pid?: number;
}

export interface WslSystemResponse {
  type: 'wsl_system_response';
  requestId: string;
  ok: boolean;
  action: WslSystemAction;
  distro: string;
  error?: string;
  code?: string;
  system?: Record<string, unknown>;
  processes?: Array<Record<string, unknown>>;
  killedPid?: number;
}

export type CompanionMessage =
  | PairingRequest
  | PairingResponse
  | ValidateTokenRequest
  | ValidateTokenResponse
  | LaunchRequest
  | LaunchResponse
  | StatusRequest
  | StatusResponse
  | ListAppsRequest
  | ListAppsResponse
  | WslListRequest
  | WslListResponse
  | WslProbeRequest
  | WslProbeResponse
  | PtyOpenRequest
  | PtyOpenResponse
  | PtyInputMessage
  | PtyResizeMessage
  | PtyCloseMessage
  | PtyOutputNotification
  | PtyExitNotification
  | LinuxPkgRequest
  | LinuxPkgResponse
  | WslFsRequest
  | WslFsResponse
  | WslSystemRequest
  | WslSystemResponse
  | ErrorResponse
  | WelcomeMessage;

export interface NativeProcessInfo {
  pid: number;
  appId: string;
  startTime: number;
  token: string;
  childProcess: any; // ChildProcess without importing
}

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

export interface LinuxPkgRequest {
  type: 'linux_pkg_request';
  token: string;
  requestId: string;
  distro: string;
  action: LinuxPackageAction;
  packageName?: string;
  query?: string;
  /** One-time sudo password; never logged or persisted by the companion. */
  password?: string;
}

export interface LinuxPkgResponse {
  type: 'linux_pkg_response';
  requestId: string;
  ok: boolean;
  action: LinuxPackageAction;
  distro: string;
  exitCode?: number | null;
  stdout?: string;
  stderr?: string;
  error?: string;
  authRequired?: boolean;
  environment?: {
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
  };
  packages?: Array<{ name: string; description: string }>;
  info?: {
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
  };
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
  storage?: {
    diskTotalBytes: number;
    diskUsedBytes: number;
    diskAvailableBytes: number;
    aptCacheBytes: number;
  };
  desktopId?: string;
}


export const COMPANION_PROTOCOL_VERSION = '1.1';
export const WRYXBRIDGE_SERVICE_NAME = 'wryxbridge';
export const DEFAULT_PORT = 9443;
export const DEFAULT_HOST = '127.0.0.1';
export const PAIRING_TOKEN_EXPIRY_MS = 5 * 60 * 1000; // 5 minutes
export const SESSION_TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours after pairing
export const MAX_PAIRING_ATTEMPTS = 3;
