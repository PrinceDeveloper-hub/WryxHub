//! WryxBridge — WryxOS Windows Companion WebSocket Server
//!
//! Secure local bridge for WryxOS browser clients: approved application
//! launching, WSL distribution discovery, Linux shell sessions, streaming file
//! transfers, WSLg GUI applications and Ubuntu APT package operations.
//!
//! Every authenticated request must carry a valid paired session token plus a
//! timestamp, unique nonce and HMAC-SHA256 signature over the canonical
//! request (see security.ts / pairing.ts). Sessions are persisted encrypted
//! with Windows DPAPI, and failed authentication attempts are audit-logged and
//! terminate the connection after repeated failures.

import WebSocket, { WebSocketServer } from 'ws';
import * as http from 'http';
import * as https from 'https';
import * as fs from 'fs';
import { getConfig, validateOrigin as validateConfiguredOrigin } from './config';
import {
  confirmPairingWithCode,
  getDeviceIdentity,
  handlePairingRequest,
  handleValidateTokenRequest,
  revokeSessionByToken,
  verifySignedRequest,
} from './pairing';
import { cleanupClientTransfers, handleFileTransferMessage } from './fileTransfer';
import { auditEvent, RateLimiter } from './security';
import { handleWslGuiRequest, killAllGuiLaunches } from './linuxGui';
import {
  handleLaunchRequest,
  handleStatusRequest,
  handleListAppsRequest,
  terminateProcess,
} from './launcher';
import {
  createPtySession,
  hasNativePty,
  isValidDistroName,
  listWslDistros,
  normalizeShell,
  probeWslDistro,
  type PtySessionHandle,
} from './wsl';
import { cancelLinuxPackageOperation, handleLinuxPackageRequest, LINUX_PACKAGE_ACTIONS } from './linuxPackages';
import { handleWslFsRequest, handleWslSystemRequest } from './linuxSystem';
import {
  LinuxPkgRequest,
  LinuxPkgCancelRequest,
  CompanionMessage,
  PairingRequest,
  PairingConfirmRequest,
  ValidateTokenRequest,
  SessionRevokeRequest,
  WslGuiRequest,
  LaunchRequest,
  StatusRequest,
  ListAppsRequest,
  WslListRequest,
  WslProbeRequest,
  WslFsRequest,
  WslSystemRequest,
  PtyOpenRequest,
  PtyInputMessage,
  PtyResizeMessage,
  PtyCloseMessage,
  COMPANION_PROTOCOL_VERSION,
  WRYXBRIDGE_SERVICE_NAME,
} from './types';

interface ClientConnection {
  ws: WebSocket;
  origin: string;
  remote: string;
  paired: boolean;
  token?: string;
  sessionId?: string;
  failedAuthCount: number;
  lastActivity: number;
  ptySessions: Set<string>;
}

interface PtySessionRecord {
  handle: PtySessionHandle;
  owner: WebSocket;
  createdAt: number;
  lastActivity: number;
}

const clients = new Map<WebSocket, ClientConnection>();
const ptySessions = new Map<string, PtySessionRecord>();
const messageIdCounter = { current: 0 };
const MAX_INPUT_CHARS = 64 * 1024;

function generateMessageId(): string {
  return `${Date.now()}-${++messageIdCounter.current}`;
}

const MAX_MESSAGES_PER_WINDOW = 2400;
const MESSAGE_RATE_WINDOW_MS = 10_000;
const MAX_FAILED_AUTH = 8;
const messageLimiter = new RateLimiter();

function validateOrigin(origin: string): boolean {
  return validateConfiguredOrigin(origin, getConfig().allowedOrigins);
}

function sendMessage(ws: WebSocket, message: CompanionMessage | Record<string, unknown>): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(message));
  }
}

function sendError(ws: WebSocket, requestId: string, error: string, code?: string): void {
  sendMessage(ws, {
    type: 'error_response',
    requestId,
    error,
    ...(code ? { code } : {}),
  });
}

function closeSessionsForClient(client: ClientConnection): void {
  for (const sessionId of Array.from(client.ptySessions)) {
    const session = ptySessions.get(sessionId);
    if (session) {
      session.handle.kill();
      ptySessions.delete(sessionId);
    }
    client.ptySessions.delete(sessionId);
  }
}

function getOwnedSession(client: ClientConnection, sessionId: string): PtySessionRecord | undefined {
  if (typeof sessionId !== 'string') return undefined;
  const session = ptySessions.get(sessionId);
  if (!session) return undefined;
  if (session.owner !== client.ws) return undefined;
  return session;
}

function registerFailedAuth(ws: WebSocket, client: ClientConnection, requestId: string, error: string, code?: string): void {
  client.failedAuthCount += 1;
  sendError(ws, requestId, error, code);
  if (client.failedAuthCount >= MAX_FAILED_AUTH) {
    auditEvent('auth_lockout', 'denied', {
      origin: client.origin,
      remote: client.remote,
      failedAttempts: client.failedAuthCount,
    });
    try {
      ws.close(4003, 'Too many authentication failures');
    } catch {
      // Socket may already be closing.
    }
  }
}

async function handleMessage(
  ws: WebSocket,
  client: ClientConnection,
  message: CompanionMessage,
): Promise<void> {
  const incomingRequestId = (message as { requestId?: unknown }).requestId;
  const requestId =
    typeof incomingRequestId === 'string' && incomingRequestId.length > 0
      ? incomingRequestId
      : generateMessageId();

  const authenticate = (): boolean => {
    const verified = verifySignedRequest(message as unknown as Record<string, unknown>, client.origin);
    if (!verified.ok) {
      auditEvent('auth_failure', 'denied', {
        origin: client.origin,
        remote: client.remote,
        type: (message as { type?: string }).type,
        code: verified.code,
        error: verified.error,
      });
      registerFailedAuth(ws, client, requestId, verified.error ?? 'Authentication required', verified.code);
      return false;
    }
    client.paired = true;
    client.token = verified.token;
    client.sessionId = verified.session?.sessionId;
    client.failedAuthCount = 0;
    return true;
  };

  const messageType = (message as { type: string }).type;
  try {
    if (typeof messageType === 'string' && messageType.startsWith('ft_')) {
      if (!authenticate()) return;
      const handled = await handleFileTransferMessage(
        ws,
        message as unknown as Record<string, unknown> & { type?: string },
        sendMessage,
      );
      if (handled) return;
      sendError(ws, requestId, `Unknown message type: ${messageType}`);
      return;
    }

    switch (messageType) {
      case 'pairing_request': {
        const response = handlePairingRequest(message as PairingRequest);
        if (response.success && response.token) {
          // Pairing completed: bind this connection to the newly created session.
          client.paired = true;
          client.token = response.token;
          client.sessionId = response.sessionId;
          client.failedAuthCount = 0;
        }
        sendMessage(ws, { ...response, requestId });
        break;
      }

      case 'pairing_confirm': {
        const request = message as PairingConfirmRequest;
        const pairingId = typeof request.pairingId === 'string' ? request.pairingId : '';
        const code = typeof request.code === 'string' ? request.code : '';
        const response = confirmPairingWithCode(pairingId, code, client.origin, request.clientInfo);
        if (response.success && response.token) {
          client.paired = true;
          client.token = response.token;
          client.sessionId = response.sessionId;
          client.failedAuthCount = 0;
        }
        sendMessage(ws, { ...response, requestId });
        break;
      }

      case 'validate_token': {
        const request = message as ValidateTokenRequest;
        const validation = handleValidateTokenRequest(request, client.origin);
        if (validation.success) {
          client.paired = true;
          client.token = request.token;
          client.sessionId = validation.sessionId;
          client.failedAuthCount = 0;
        } else {
          auditEvent('validate_token', 'denied', {
            origin: client.origin,
            remote: client.remote,
            error: validation.error,
          });
          registerFailedAuth(ws, client, requestId, validation.error ?? 'Invalid session');
        }
        sendMessage(ws, { ...validation, requestId });
        break;
      }

      case 'session_revoke': {
        if (!authenticate()) return;
        const request = message as SessionRevokeRequest;
        const success = revokeSessionByToken(client.token ?? request.token, client.origin);
        if (success) {
          client.paired = false;
          client.token = undefined;
          client.sessionId = undefined;
        }
        sendMessage(ws, { type: 'session_revoke_response', requestId, success });
        break;
      }

      case 'launch_request': {
        if (!authenticate()) return;
        const launchRequest = message as LaunchRequest;
        launchRequest.token = client.token!;
        launchRequest.requestId = requestId;
        const response = handleLaunchRequest(launchRequest, client.origin);
        sendMessage(ws, { ...response, requestId });
        break;
      }

      case 'status_request': {
        if (!authenticate()) return;
        const statusRequest = message as StatusRequest;
        statusRequest.token = client.token!;
        statusRequest.requestId = requestId;
        const response = handleStatusRequest(statusRequest, client.origin);
        sendMessage(ws, { ...response, requestId });
        break;
      }

      case 'list_apps_request': {
        if (!authenticate()) return;
        const listRequest = message as ListAppsRequest;
        listRequest.token = client.token!;
        listRequest.requestId = requestId;
        const response = handleListAppsRequest(listRequest, client.origin);
        sendMessage(ws, { ...response, requestId });
        break;
      }

      case 'terminate_request': {
        if (!authenticate()) return;
        const { pid } = message as unknown as { pid: number };
        const success = terminateProcess(pid, client.token!);
        sendMessage(ws, {
          type: 'terminate_response',
          requestId,
          success,
        });
        break;
      }

      case 'wsl_list_request': {
        if (!authenticate()) return;
        const config = getConfig();
        if (config.wslEnabled === false) {
          sendMessage(ws, {
            type: 'wsl_list_response',
            requestId,
            available: false,
            distros: [],
            error: 'WSL integration is disabled in the WryxBridge configuration',
          });
          return;
        }
        const result = await listWslDistros();
        sendMessage(ws, {
          type: 'wsl_list_response',
          requestId,
          available: result.available,
          distros: result.distros,
          error: result.error,
        });
        break;
      }

      case 'wsl_probe_request': {
        if (!authenticate()) return;
        const request = message as WslProbeRequest;
        const config = getConfig();
        if (config.wslEnabled === false) {
          sendMessage(ws, {
            type: 'wsl_probe_response',
            requestId,
            reachable: false,
            distro: request.distro,
            error: 'WSL integration is disabled in the WryxBridge configuration',
          });
          return;
        }
        if (!isValidDistroName(request.distro)) {
          sendMessage(ws, {
            type: 'wsl_probe_response',
            requestId,
            reachable: false,
            distro: request.distro,
            error: 'Invalid distribution name',
          });
          return;
        }
        const result = await probeWslDistro(request.distro);
        sendMessage(ws, { type: 'wsl_probe_response', requestId, ...result });
        break;
      }

      case 'pty_open_request': {
        if (!authenticate()) return;
        const request = message as PtyOpenRequest;
        const config = getConfig();
        if (config.wslEnabled === false) {
          sendMessage(ws, {
            type: 'pty_open_response',
            requestId,
            success: false,
            error: 'WSL integration is disabled in the WryxBridge configuration',
          });
          return;
        }
        if (!isValidDistroName(request.distro)) {
          sendMessage(ws, {
            type: 'pty_open_response',
            requestId,
            success: false,
            error: 'Invalid distribution name',
          });
          return;
        }
        const maxSessions = config.maxPtySessions ?? 8;
        if (ptySessions.size >= maxSessions) {
          sendMessage(ws, {
            type: 'pty_open_response',
            requestId,
            success: false,
            error: `Maximum concurrent Linux sessions (${maxSessions}) reached`,
          });
          return;
        }

        const shell = normalizeShell(request.shell);
        let activeSessionId = '';
        const created = createPtySession({
          distro: request.distro,
          shell,
          cols: request.cols,
          rows: request.rows,
          callbacks: {
            onData: (data) => {
              if (activeSessionId) {
                sendMessage(ws, { type: 'pty_output', sessionId: activeSessionId, data });
              }
            },
            onExit: (exitCode, signal) => {
              if (!activeSessionId) return;
              sendMessage(ws, { type: 'pty_exit', sessionId: activeSessionId, exitCode, signal });
              const record = ptySessions.get(activeSessionId);
              if (record) {
                ptySessions.delete(activeSessionId);
                client.ptySessions.delete(activeSessionId);
              }
            },
          },
        });

        if (!created.ok) {
          sendMessage(ws, {
            type: 'pty_open_response',
            requestId,
            success: false,
            error: created.error,
          });
          return;
        }

        const handle = created.handle;
        activeSessionId = handle.id;
        ptySessions.set(handle.id, {
          handle,
          owner: ws,
          createdAt: Date.now(),
          lastActivity: Date.now(),
        });
        client.ptySessions.add(handle.id);

        sendMessage(ws, {
          type: 'pty_open_response',
          requestId,
          success: true,
          sessionId: handle.id,
          distro: handle.distro,
          shell: handle.shell,
          pty: handle.pty,
        });
        break;
      }

      case 'pty_input': {
        if (!authenticate()) return;
        const request = message as PtyInputMessage;
        const session = getOwnedSession(client, request.sessionId);
        if (!session) {
          if (request.requestId) sendError(ws, requestId, 'Unknown or unauthorized session');
          return;
        }
        if (typeof request.data !== 'string') return;
        if (request.data.length > MAX_INPUT_CHARS) {
          sendError(ws, requestId, 'Input exceeds maximum length');
          return;
        }
        session.lastActivity = Date.now();
        session.handle.write(request.data);
        break;
      }

      case 'pty_resize': {
        if (!authenticate()) return;
        const request = message as PtyResizeMessage;
        const session = getOwnedSession(client, request.sessionId);
        if (!session) return;
        session.lastActivity = Date.now();
        session.handle.resize(request.cols, request.rows);
        break;
      }

      case 'pty_close': {
        if (!authenticate()) return;
        const request = message as PtyCloseMessage;
        const session = getOwnedSession(client, request.sessionId);
        if (!session) return;
        session.handle.kill();
        ptySessions.delete(request.sessionId);
        client.ptySessions.delete(request.sessionId);
        break;
      }

      case 'linux_pkg_request': {
        if (!authenticate()) return;
        const request = message as LinuxPkgRequest;
        const config = getConfig();
        if (config.wslEnabled === false) {
          sendMessage(ws, {
            type: 'linux_pkg_response',
            requestId,
            ok: false,
            action: request.action,
            distro: request.distro,
            error: 'WSL integration is disabled in the WryxBridge configuration',
          });
          return;
        }
        if (!isValidDistroName(request.distro)) {
          sendMessage(ws, {
            type: 'linux_pkg_response',
            requestId,
            ok: false,
            action: request.action,
            distro: request.distro,
            error: 'Invalid distribution name',
          });
          return;
        }
        if (!LINUX_PACKAGE_ACTIONS.includes(request.action)) {
          sendMessage(ws, {
            type: 'linux_pkg_response',
            requestId,
            ok: false,
            action: request.action,
            distro: request.distro,
            error: 'Unsupported Linux package action',
          });
          return;
        }
        // Pass only allowlisted fields; passwords are forwarded to sudo stdin
        // and are never logged or included in responses.
        const response = await handleLinuxPackageRequest(
          {
            distro: request.distro,
            action: request.action,
            packageName: typeof request.packageName === 'string' ? request.packageName : undefined,
            query: typeof request.query === 'string' ? request.query : undefined,
            password: typeof request.password === 'string' ? request.password : undefined,
          },
          requestId,
        );
        sendMessage(ws, { type: 'linux_pkg_response', requestId, ...response });
        break;
      }

      case 'linux_pkg_cancel': {
        if (!authenticate()) return;
        const request = message as LinuxPkgCancelRequest;
        const operationRequestId =
          typeof request.operationRequestId === 'string' ? request.operationRequestId : '';
        const cancelled = operationRequestId ? cancelLinuxPackageOperation(operationRequestId) : false;
        sendMessage(ws, {
          type: 'linux_pkg_cancel_response',
          requestId,
          ok: cancelled,
          cancelled,
          operationRequestId: operationRequestId || undefined,
          ...(cancelled
            ? {}
            : { error: 'No matching in-flight package operation could be cancelled' }),
        });
        break;
      }

      case 'wsl_fs_request': {
        if (!authenticate()) return;
        const request = message as WslFsRequest;
        if (getConfig().wslEnabled === false) {
          sendMessage(ws, {
            type: 'wsl_fs_response',
            requestId,
            ok: false,
            action: request.action,
            distro: request.distro,
            code: 'not_connected',
            error: 'WSL integration is disabled in the WryxBridge configuration',
          });
          return;
        }
        const response = await handleWslFsRequest({
          distro: typeof request.distro === 'string' ? request.distro : '',
          action: request.action,
          path: typeof request.path === 'string' ? request.path : '',
          destination: typeof request.destination === 'string' ? request.destination : undefined,
          content: typeof request.content === 'string' ? request.content : undefined,
        });
        sendMessage(ws, { type: 'wsl_fs_response', requestId, ...response });
        break;
      }

      case 'wsl_system_request': {
        if (!authenticate()) return;
        const request = message as WslSystemRequest;
        if (getConfig().wslEnabled === false) {
          sendMessage(ws, {
            type: 'wsl_system_response',
            requestId,
            ok: false,
            action: request.action,
            distro: request.distro,
            code: 'not_connected',
            error: 'WSL integration is disabled in the WryxBridge configuration',
          });
          return;
        }
        const response = await handleWslSystemRequest({
          distro: typeof request.distro === 'string' ? request.distro : '',
          action: request.action,
          pid: typeof request.pid === 'number' ? request.pid : undefined,
        });
        sendMessage(ws, { type: 'wsl_system_response', requestId, ...response });
        break;
      }

      case 'wsl_gui_request': {
        if (!authenticate()) return;
        const request = message as WslGuiRequest;
        if (getConfig().wslEnabled === false) {
          sendMessage(ws, {
            type: 'wsl_gui_response',
            requestId,
            ok: false,
            action: request.action,
            distro: request.distro,
            error: 'WSL integration is disabled in the WryxBridge configuration',
            code: 'disabled',
          });
          return;
        }
        const response = await handleWslGuiRequest(request);
        sendMessage(ws, { type: 'wsl_gui_response', requestId, ...response });
        break;
      }

      case 'ping': {
        sendMessage(ws, { type: 'pong', requestId });
        break;
      }

      default:
        sendError(ws, requestId, `Unknown message type: ${(message as { type?: string }).type}`);
    }
  } catch (error) {
    console.error('Error handling message:', error);
    sendError(ws, requestId, error instanceof Error ? error.message : String(error));
  }
}

function createServer(): http.Server {
  const config = getConfig();

  const requestListener = (req: http.IncomingMessage, res: http.ServerResponse): void => {
    const pathname = (req.url ?? '/').split('?')[0];
    if (req.method === 'GET' && pathname === '/health') {
      res.writeHead(200, {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*',
      });
      res.end(
        JSON.stringify({
          service: WRYXBRIDGE_SERVICE_NAME,
          status: 'ok',
          protocolVersion: COMPANION_PROTOCOL_VERSION,
          wslEnabled: config.wslEnabled !== false,
          nativePty: hasNativePty(),
          tls: tlsEnabled,
        }),
      );
      return;
    }
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('WryxBridge companion');
  };

  let tlsEnabled = false;
  let server: http.Server | https.Server;

  if (config.tlsCertPath && config.tlsKeyPath) {
    try {
      const cert = fs.readFileSync(config.tlsCertPath);
      const key = fs.readFileSync(config.tlsKeyPath);
      server = https.createServer({ cert, key }, requestListener);
      tlsEnabled = true;
    } catch (error) {
      // Fail closed: silently downgrading to plaintext could expose a
      // non-loopback bind (or an HTTPS-hosted page) without encryption.
      console.error('TLS configuration failed; refusing to start without TLS:', error);
      throw new Error('TLS configuration failed; companion will not fall back to plaintext');
    }
  } else {
    server = http.createServer(requestListener);
  }

  const wss = new WebSocketServer({ server });

  wss.on('connection', (ws, req) => {
    const origin = req.headers.origin || '';
    const clientIp = req.socket.remoteAddress || 'unknown';

    console.log(`New connection from ${clientIp}, origin: ${origin}`);

    if (!validateOrigin(origin)) {
      console.warn(`Rejected connection from unauthorized origin: ${origin}`);
      auditEvent('connection_rejected', 'denied', { origin, remote: clientIp, reason: 'origin_not_allowed' });
      ws.close(4001, 'Unauthorized origin');
      return;
    }

    const client: ClientConnection = {
      ws,
      origin,
      remote: clientIp,
      paired: false,
      failedAuthCount: 0,
      lastActivity: Date.now(),
      ptySessions: new Set(),
    };

    clients.set(ws, client);
    const identity = getDeviceIdentity();
    auditEvent('connection', 'allowed', { origin, remote: clientIp });

    ws.on('message', (data) => {
      try {
        client.lastActivity = Date.now();
        if (!messageLimiter.allow(`conn:${client.remote}`, MAX_MESSAGES_PER_WINDOW, MESSAGE_RATE_WINDOW_MS)) {
          auditEvent('rate_limited', 'denied', { origin: client.origin, remote: client.remote });
          try {
            ws.close(4008, 'Rate limit exceeded');
          } catch {
            // Socket may already be closing.
          }
          return;
        }
        const message = JSON.parse(data.toString()) as CompanionMessage;
        void handleMessage(ws, client, message);
      } catch (error) {
        console.error('Failed to parse message:', error);
        sendError(ws, generateMessageId(), 'Invalid message format');
      }
    });

    const cleanup = (reason: string): void => {
      if (!clients.has(ws)) return;
      clients.delete(ws);
      closeSessionsForClient(client);
      cleanupClientTransfers(ws);
      auditEvent('disconnect', 'info', { origin: client.origin, remote: client.remote, reason });
    };

    ws.on('close', (code, reason) => {
      const reasonText = reason?.toString?.() ?? '';
      console.log(`Connection closed: ${origin} (code: ${code}, reason: ${reasonText})`);
      cleanup(`close:${code}`);
    });

    ws.on('error', (error) => {
      console.error(`WebSocket error for ${origin}:`, error);
      cleanup('error');
    });

    sendMessage(ws, {
      type: 'welcome',
      protocolVersion: COMPANION_PROTOCOL_VERSION,
      serverTime: Date.now(),
      service: WRYXBRIDGE_SERVICE_NAME,
      deviceId: identity.deviceId,
      deviceName: identity.deviceName,
    });
  });

  return server as http.Server;
}

function startServer(): Promise<void> {
  return new Promise((resolve, reject) => {
    const config = getConfig();
    const server = createServer();

    server.listen(config.port, config.host, () => {
      const tls = Boolean(config.tlsCertPath && config.tlsKeyPath);
      console.log(
        `WryxBridge companion listening on ${config.host}:${config.port} (${tls ? 'wss/https' : 'ws/http — loopback only'})`,
      );
      console.log(`Allowed origins: ${config.allowedOrigins.join(', ')}`);
      const loopbackHost = ['127.0.0.1', 'localhost', '::1'].includes(String(config.host).toLowerCase());
      const autoPair = config.requirePairingCode !== true && loopbackHost;
      console.log(
        autoPair
          ? 'Pairing: auto-approve allowed origins on loopback (no code required)'
          : 'Pairing: 6-digit approval code required for new browsers',
      );
      if (!tls) {
        console.warn(
          'TLS is not configured. ws:// works from http://localhost pages only; HTTPS-hosted WryxHub requires tlsCertPath/tlsKeyPath.',
        );
      }
      resolve();
    });

    server.on('error', (error) => {
      console.error('Server error:', error);
      reject(error);
    });
  });
}

// Heartbeat to clean up stale connections
const heartbeat = setInterval(() => {
  const now = Date.now();
  for (const [ws, client] of clients.entries()) {
    if (now - client.lastActivity > 60000) {
      console.log(`Closing stale connection from ${client.origin}`);
      ws.close(4002, 'Inactivity timeout');
    }
  }
}, 30000);
heartbeat.unref?.();

const shutdown = (): void => {
  killAllGuiLaunches();
};

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);

export { startServer, clients, ptySessions };
