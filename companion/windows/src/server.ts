//! WryxBridge — WryxOS Windows Companion WebSocket Server
//!
//! Secure local bridge for WryxOS browser clients: approved application
//! launching, WSL distribution discovery, and Linux shell sessions.

import WebSocket, { WebSocketServer } from 'ws';
import * as http from 'http';
import * as https from 'https';
import * as fs from 'fs';
import { getConfig } from './config';
import { confirmPairing, handlePairingRequest, validatePairingToken } from './pairing';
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
import { handleLinuxPackageRequest, LINUX_PACKAGE_ACTIONS } from './linuxPackages';
import { handleWslFsRequest, handleWslSystemRequest } from './linuxSystem';
import {
  LinuxPkgRequest,
  CompanionMessage,
  PairingRequest,
  ValidateTokenRequest,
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
  paired: boolean;
  token?: string;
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

function validateOrigin(origin: string): boolean {
  const config = getConfig();
  try {
    const originUrl = new URL(origin);
    if (!['http:', 'https:'].includes(originUrl.protocol)) return false;
    return config.allowedOrigins.some((allowed) => {
      if (allowed === '*') return true;
      if (allowed === origin) return true;
      if (allowed.startsWith('*.')) {
        const domain = allowed.slice(2);
        return originUrl.hostname === domain || originUrl.hostname.endsWith(`.${domain}`);
      }
      return false;
    });
  } catch {
    return false;
  }
}

function sendMessage(ws: WebSocket, message: CompanionMessage | Record<string, unknown>): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(message));
  }
}

function sendError(ws: WebSocket, requestId: string, error: string): void {
  sendMessage(ws, {
    type: 'error_response',
    requestId,
    error,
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

  const requirePaired = (): boolean => {
    if (!client.paired || !client.token) {
      sendError(ws, requestId, 'Not paired');
      return false;
    }
    return true;
  };

  const messageType = (message as { type: string }).type;
  try {
    switch (messageType) {
      case 'pairing_request': {
        const response = handlePairingRequest(message as PairingRequest);
        if (response.success && response.token) {
          // Origin is validated and the client explicitly requested pairing.
          confirmPairing(response.token);
          client.paired = true;
          client.token = response.token;
        }
        sendMessage(ws, { ...response, requestId });
        break;
      }

      case 'validate_token': {
        const request = message as ValidateTokenRequest;
        const validation = validatePairingToken(request.token, client.origin);
        if (validation.valid) {
          client.paired = true;
          client.token = request.token;
        }
        sendMessage(ws, {
          type: 'validate_token_response',
          requestId,
          success: validation.valid,
          error: validation.error,
        });
        break;
      }

      case 'launch_request': {
        if (!requirePaired()) return;
        const launchRequest = message as LaunchRequest;
        launchRequest.token = client.token!;
        launchRequest.requestId = requestId;
        const response = handleLaunchRequest(launchRequest, client.origin);
        sendMessage(ws, { ...response, requestId });
        break;
      }

      case 'status_request': {
        if (!requirePaired()) return;
        const statusRequest = message as StatusRequest;
        statusRequest.token = client.token!;
        statusRequest.requestId = requestId;
        const response = handleStatusRequest(statusRequest, client.origin);
        sendMessage(ws, { ...response, requestId });
        break;
      }

      case 'list_apps_request': {
        if (!requirePaired()) return;
        const listRequest = message as ListAppsRequest;
        listRequest.token = client.token!;
        listRequest.requestId = requestId;
        const response = handleListAppsRequest(listRequest, client.origin);
        sendMessage(ws, { ...response, requestId });
        break;
      }

      case 'terminate_request': {
        if (!requirePaired()) return;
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
        if (!requirePaired()) return;
        const request = message as WslListRequest;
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
        if (!requirePaired()) return;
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
        if (!requirePaired()) return;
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
        const request = message as PtyResizeMessage;
        const session = getOwnedSession(client, request.sessionId);
        if (!session) return;
        session.lastActivity = Date.now();
        session.handle.resize(request.cols, request.rows);
        break;
      }

      case 'pty_close': {
        const request = message as PtyCloseMessage;
        const session = getOwnedSession(client, request.sessionId);
        if (!session) return;
        session.handle.kill();
        ptySessions.delete(request.sessionId);
        client.ptySessions.delete(request.sessionId);
        break;
      }

      case 'linux_pkg_request': {
        if (!requirePaired()) return;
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
        const response = await handleLinuxPackageRequest({
          distro: request.distro,
          action: request.action,
          packageName: typeof request.packageName === 'string' ? request.packageName : undefined,
          query: typeof request.query === 'string' ? request.query : undefined,
          password: typeof request.password === 'string' ? request.password : undefined,
        });
        sendMessage(ws, { type: 'linux_pkg_response', requestId, ...response });
        break;
      }

      case 'wsl_fs_request': {
        if (!requirePaired()) return;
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
        if (!requirePaired()) return;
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
      console.warn('TLS configuration failed, falling back to plain HTTP/WS:', error);
      server = http.createServer(requestListener);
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
      ws.close(4001, 'Unauthorized origin');
      return;
    }

    const client: ClientConnection = {
      ws,
      origin,
      paired: false,
      lastActivity: Date.now(),
      ptySessions: new Set(),
    };

    clients.set(ws, client);

    ws.on('message', (data) => {
      try {
        client.lastActivity = Date.now();
        const message = JSON.parse(data.toString()) as CompanionMessage;
        void handleMessage(ws, client, message);
      } catch (error) {
        console.error('Failed to parse message:', error);
        sendError(ws, generateMessageId(), 'Invalid message format');
      }
    });

    ws.on('close', (code, reason) => {
      console.log(`Connection closed: ${origin} (code: ${code}, reason: ${reason})`);
      closeSessionsForClient(client);
      clients.delete(ws);
    });

    ws.on('error', (error) => {
      console.error(`WebSocket error for ${origin}:`, error);
      closeSessionsForClient(client);
      clients.delete(ws);
    });

    sendMessage(ws, {
      type: 'welcome',
      protocolVersion: COMPANION_PROTOCOL_VERSION,
      serverTime: Date.now(),
      service: WRYXBRIDGE_SERVICE_NAME,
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
setInterval(() => {
  const now = Date.now();
  for (const [ws, client] of clients.entries()) {
    if (now - client.lastActivity > 60000) {
      console.log(`Closing stale connection from ${client.origin}`);
      ws.close(4002, 'Inactivity timeout');
    }
  }
}, 30000);

export { startServer, clients, ptySessions };
