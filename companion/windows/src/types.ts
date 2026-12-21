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
  /** Streaming transfer defaults (bytes per chunk, concurrent transfers, max file size). */
  transferChunkSizeBytes?: number;
  maxConcurrentTransfers?: number;
  maxTransferBytes?: number;
  /** Lifetime of a paired browser session. */
  sessionTtlMs?: number;
  /** Bind a non-loopback interface only when explicitly enabled together with TLS. */
  allowRemote?: boolean;
  /**
   * Require a 6-digit approval code for every new browser pairing.
   * Default false: allowed origins on a loopback bind are paired automatically.
   * A non-loopback bind always requires the code regardless of this setting.
   */
  requirePairingCode?: boolean;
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
  requestId?: string;
  /** Optional second step: confirm a pending pairing with the displayed code. */
  pairingId?: string;
  code?: string;
  deviceName?: string;
}

export interface PairingResponse {
  type: 'pairing_response';
  requestId?: string;
  success: boolean;
  token?: string;
  hmacKey?: string;
  deviceId?: string;
  deviceName?: string;
  sessionId?: string;
  expiresAt?: number;
  pending?: boolean;
  requiresApproval?: boolean;
  pairingId?: string;
  error?: string;
}

export interface PairingConfirmRequest {
  type: 'pairing_confirm';
  requestId?: string;
  pairingId: string;
  code: string;
  origin: string;
  clientInfo?: {
    userAgent?: string;
    wryxosVersion?: string;
  };
  deviceName?: string;
}

export interface ValidateTokenRequest {
  type: 'validate_token';
  token: string;
  requestId?: string;
  timestamp?: number;
  nonce?: string;
  signature?: string;
}

export interface ValidateTokenResponse {
  type: 'validate_token_response';
  requestId?: string;
  success: boolean;
  expiresAt?: number;
  deviceId?: string;
  sessionId?: string;
  error?: string;
}

export interface SessionRevokeRequest {
  type: 'session_revoke';
  token: string;
  requestId: string;
  timestamp?: number;
  nonce?: string;
  signature?: string;
}

export interface SessionRevokeResponse {
  type: 'session_revoke_response';
  requestId: string;
  success: boolean;
  error?: string;
}

/** Fields added to every authenticated request for signature + replay checks. */
export interface AuthenticatedRequestFields {
  token: string;
  requestId: string;
  timestamp?: number;
  nonce?: string;
  signature?: string;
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

export interface PtyInputMessage extends AuthenticatedRequestFields {
  type: 'pty_input';
  sessionId: string;
  data: string;
}

export interface PtyResizeMessage extends AuthenticatedRequestFields {
  type: 'pty_resize';
  sessionId: string;
  cols: number;
  rows: number;
}

export interface PtyCloseMessage extends AuthenticatedRequestFields {
  type: 'pty_close';
  sessionId: string;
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
  deviceId?: string;
  deviceName?: string;
}

export interface PairingInfo {
  pairingId: string;
  origin: string;
  createdAt: number;
  expiresAt: number;
  attempts: number;
  maxAttempts: number;
  confirmed: boolean;
  codeHash: string;
  clientName?: string;
}

/** Persisted paired session metadata (secrets live in DPAPI storage). */
export interface CompanionSessionInfo {
  sessionId: string;
  tokenHash: string;
  hmacKey: string;
  deviceId: string;
  deviceName: string;
  origin: string;
  clientName?: string;
  createdAt: number;
  expiresAt: number;
  lastUsedAt: number;
  revokedAt?: number;
}

export type FileTransferErrorCode =
  | 'invalid'
  | 'not_found'
  | 'permission_denied'
  | 'exists'
  | 'too_large'
  | 'no_space'
  | 'busy'
  | 'cancelled'
  | 'integrity'
  | 'not_directory'
  | 'is_directory'
  | 'not_connected'
  | 'failed';

export interface FtDownloadStartRequest extends AuthenticatedRequestFields {
  type: 'ft_download_start';
  distro: string;
  path: string;
  offset?: number;
  chunkSize?: number;
}

export interface FtDownloadStartResponse {
  type: 'ft_download_start_response';
  requestId: string;
  ok: boolean;
  distro: string;
  path: string;
  transferId?: string;
  size?: number;
  chunkSize?: number;
  offset?: number;
  error?: string;
  code?: FileTransferErrorCode;
}

export interface FtDownloadChunkMessage {
  type: 'ft_download_chunk';
  transferId: string;
  index: number;
  offset: number;
  length: number;
  /** Base64 encoded bytes for this chunk. */
  data: string;
}

export interface FtDownloadAckMessage extends AuthenticatedRequestFields {
  type: 'ft_download_ack';
  transferId: string;
  receivedBytes: number;
}

export interface FtDownloadCompleteMessage {
  type: 'ft_download_complete';
  transferId: string;
  size: number;
  sha256: string;
}

export interface FtDownloadCancelMessage extends AuthenticatedRequestFields {
  type: 'ft_download_cancel';
  transferId: string;
}

export interface FtDownloadCancelResponse {
  type: 'ft_download_cancel_response';
  requestId: string;
  ok: boolean;
  transferId?: string;
  error?: string;
}

export interface FtDownloadErrorMessage {
  type: 'ft_download_error';
  transferId: string;
  error: string;
  code?: FileTransferErrorCode;
}

export interface FtUploadStartRequest extends AuthenticatedRequestFields {
  type: 'ft_upload_start';
  distro: string;
  path: string;
  size: number;
  sha256: string;
  transferId?: string;
  offset?: number;
}

export interface FtUploadStartResponse {
  type: 'ft_upload_start_response';
  requestId: string;
  ok: boolean;
  distro: string;
  path: string;
  transferId?: string;
  offset?: number;
  /** True when the companion resumed an existing staged upload. */
  resumed?: boolean;
  error?: string;
  code?: FileTransferErrorCode;
}

export interface FtUploadChunkRequest extends AuthenticatedRequestFields {
  type: 'ft_upload_chunk';
  transferId: string;
  offset: number;
  /** Base64 encoded bytes. */
  data: string;
}

export interface FtUploadChunkResponse {
  type: 'ft_upload_chunk_response';
  requestId: string;
  ok: boolean;
  transferId?: string;
  received?: number;
  error?: string;
  code?: FileTransferErrorCode;
}

export interface FtUploadFinishRequest extends AuthenticatedRequestFields {
  type: 'ft_upload_finish';
  transferId: string;
}

export interface FtUploadFinishResponse {
  type: 'ft_upload_finish_response';
  requestId: string;
  ok: boolean;
  distro: string;
  path: string;
  transferId?: string;
  size?: number;
  sha256?: string;
  error?: string;
  code?: FileTransferErrorCode;
}

export interface FtUploadCancelRequest extends AuthenticatedRequestFields {
  type: 'ft_upload_cancel';
  transferId: string;
}

export interface FtUploadCancelResponse {
  type: 'ft_upload_cancel_response';
  requestId: string;
  ok: boolean;
  transferId?: string;
  error?: string;
}

export interface WslDesktopEntry {
  desktopId: string;
  name: string;
  comment?: string;
  icon?: string;
  exec: string;
  categories?: string[];
  path?: string;
  terminal: boolean;
}

export interface WslGuiEnvironmentStatus {
  wslgAvailable: boolean;
  display?: string;
  waylandDisplay?: string;
  gtkLaunchAvailable?: boolean;
  missingDependencies: string[];
}

export interface WslGuiLaunchInfo {
  launchId: string;
  desktopId: string;
  packageName?: string;
  name: string;
  status: 'launching' | 'running' | 'exited' | 'failed';
  pid?: number;
  linuxPid?: number;
  exitCode?: number | null;
  signal?: string | null;
  startedAt: number;
  endedAt?: number;
  error?: string;
  missingDependency?: string;
}

export type WslGuiAction = 'list' | 'launch' | 'status' | 'stop';

export interface WslGuiRequest extends AuthenticatedRequestFields {
  type: 'wsl_gui_request';
  distro: string;
  action: WslGuiAction;
  desktopId?: string;
  packageName?: string;
  launchId?: string;
}

export interface WslGuiResponse {
  type: 'wsl_gui_response';
  requestId: string;
  ok: boolean;
  action: WslGuiAction;
  distro: string;
  entries?: WslDesktopEntry[];
  launch?: WslGuiLaunchInfo;
  launches?: WslGuiLaunchInfo[];
  wslg?: WslGuiEnvironmentStatus;
  desktopId?: string;
  launchId?: string;
  error?: string;
  code?: string;
  missingDependency?: string;
}

export interface LinuxPkgCancelRequest extends AuthenticatedRequestFields {
  type: 'linux_pkg_cancel';
  distro: string;
  /** requestId of the in-flight linux_pkg_request to cancel. */
  operationRequestId: string;
}

export interface LinuxPkgCancelResponse {
  type: 'linux_pkg_cancel_response';
  requestId: string;
  ok: boolean;
  cancelled: boolean;
  operationRequestId?: string;
  error?: string;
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
  | LinuxPkgCancelRequest
  | LinuxPkgCancelResponse
  | WslFsRequest
  | WslFsResponse
  | WslSystemRequest
  | WslSystemResponse
  | PairingConfirmRequest
  | SessionRevokeRequest
  | SessionRevokeResponse
  | FtDownloadStartRequest
  | FtDownloadStartResponse
  | FtDownloadChunkMessage
  | FtDownloadAckMessage
  | FtDownloadCompleteMessage
  | FtDownloadCancelMessage
  | FtDownloadCancelResponse
  | FtDownloadErrorMessage
  | FtUploadStartRequest
  | FtUploadStartResponse
  | FtUploadChunkRequest
  | FtUploadChunkResponse
  | FtUploadFinishRequest
  | FtUploadFinishResponse
  | FtUploadCancelRequest
  | FtUploadCancelResponse
  | WslGuiRequest
  | WslGuiResponse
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
  code?: string;
  cancelled?: boolean;
  launchId?: string;
  launch?: WslGuiLaunchInfo;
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
