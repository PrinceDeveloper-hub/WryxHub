//! WryxOS Networking Service
//!
//! Browser-compatible networking with fetch, WebSocket, request tracking,
//! permission enforcement, and offline awareness.

import { resourceMonitor } from './monitor';

export interface NetworkConfig {
  defaultTimeout: number;
  maxRetries: number;
  retryDelay: number;
  allowedDomains?: string[];
  blockedDomains?: string[];
}

export interface FetchOptions extends RequestInit {
  timeout?: number;
  retries?: number;
  skipPermissionCheck?: boolean;
}

export interface NetworkRequest {
  id: string;
  url: string;
  method: string;
  timestamp: number;
  status: 'pending' | 'completed' | 'failed';
  responseTime?: number;
  error?: string;
}

export interface WebSocketConnection {
  id: string;
  url: string;
  protocol: string;
  connectedAt: number;
  lastActivity: number;
  readyState: WebSocket['readyState'];
  messageCount: number;
  bytesReceived: number;
  bytesSent: number;
}

const DEFAULT_CONFIG: NetworkConfig = {
  defaultTimeout: 10000,
  maxRetries: 3,
  retryDelay: 1000,
  allowedDomains: undefined,
  blockedDomains: undefined,
};

let config = { ...DEFAULT_CONFIG };
const pendingRequests = new Map<string, NetworkRequest>();
const wsConnections = new Map<string, WebSocketConnection>();
const requestListeners = new Set<(request: NetworkRequest) => void>();
let networkOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
let requestIdCounter = 0;

function generateRequestId(): string {
  return `req-${Date.now()}-${++requestIdCounter}`;
}

function isOriginAllowed(url: string): boolean {
  try {
    const parsed = new URL(url);
    const hostname = parsed.hostname;

    if (config.blockedDomains?.some((blocked) => hostname === blocked || hostname.endsWith(`.${blocked}`))) {
      return false;
    }

    if (config.allowedDomains?.length) {
      return config.allowedDomains.some((allowed) => hostname === allowed || hostname.endsWith(`.${allowed}`));
    }

    return true;
  } catch {
    return false;
  }
}

function emitRequestUpdate(request: NetworkRequest): void {
  for (const listener of requestListeners) {
    try {
      listener(request);
    } catch {
      // Ignore
    }
  }
}

export function configureNetwork(customConfig: Partial<NetworkConfig>): void {
  config = { ...config, ...customConfig };
}

export function getNetworkConfig(): NetworkConfig {
  return { ...config };
}

export function isOnline(): boolean {
  return networkOnline;
}

export function onNetworkStatusChange(listener: (online: boolean) => void): () => void {
  const handler = () => {
    networkOnline = navigator.onLine;
    listener(networkOnline);
  };

  window.addEventListener('online', handler);
  window.addEventListener('offline', handler);

  return () => {
    window.removeEventListener('online', handler);
    window.removeEventListener('offline', handler);
  };
}

export function onRequest(listener: (request: NetworkRequest) => void): () => void {
  requestListeners.add(listener);
  return () => requestListeners.delete(listener);
}

export async function fetchWithTimeout(
  url: string,
  options: FetchOptions = {}
): Promise<Response> {
  const requestId = generateRequestId();
  const startTime = Date.now();

  const request: NetworkRequest = {
    id: requestId,
    url,
    method: options.method || 'GET',
    timestamp: startTime,
    status: 'pending',
  };

  pendingRequests.set(requestId, request);
  emitRequestUpdate(request);

  // Check permissions
  if (!options.skipPermissionCheck && !isOriginAllowed(url)) {
    const error = 'Domain not allowed by network policy';
    request.status = 'failed';
    request.error = error;
    emitRequestUpdate(request);
    pendingRequests.delete(requestId);
    throw new Error(error);
  }

  // Check offline
  if (!networkOnline) {
    const error = 'Network offline';
    request.status = 'failed';
    request.error = error;
    emitRequestUpdate(request);
    pendingRequests.delete(requestId);
    throw new Error(error);
  }

  const timeout = options.timeout || config.defaultTimeout;
  const maxRetries = options.retries ?? config.maxRetries;
  const retryDelay = config.retryDelay;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      const responseTime = Date.now() - startTime;
      request.status = 'completed';
      request.responseTime = responseTime;
      emitRequestUpdate(request);
      pendingRequests.delete(requestId);

      // Record network activity
      const contentLength = response.headers.get('content-length');
      if (contentLength) {
        resourceMonitor.recordNetworkActivity(0, parseInt(contentLength, 10));
      }

      return response;
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));

      if (error instanceof DOMException && error.name === 'AbortError') {
        lastError = new Error('Request timeout');
      }

      if (attempt < maxRetries) {
        await new Promise((resolve) => setTimeout(resolve, retryDelay * (attempt + 1)));
      }
    }
  }

  clearTimeout(timeoutId);

  const error = lastError?.message || 'Unknown error';
  request.status = 'failed';
  request.error = error;
  emitRequestUpdate(request);
  pendingRequests.delete(requestId);

  throw new Error(error);
}

// Convenience methods
export async function get(url: string, options: FetchOptions = {}): Promise<Response> {
  return fetchWithTimeout(url, { ...options, method: 'GET' });
}

export async function post(url: string, body: any, options: FetchOptions = {}): Promise<Response> {
  return fetchWithTimeout(url, {
    ...options,
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

export async function put(url: string, body: any, options: FetchOptions = {}): Promise<Response> {
  return fetchWithTimeout(url, {
    ...options,
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

export async function del(url: string, options: FetchOptions = {}): Promise<Response> {
  return fetchWithTimeout(url, { ...options, method: 'DELETE' });
}

// WebSocket wrapper with tracking
export class TrackedWebSocket {
  public ws: WebSocket;
  public connection: WebSocketConnection;

  constructor(url: string, protocols?: string | string[]) {
    this.ws = new WebSocket(url, protocols);
    this.connection = {
      id: `ws-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      url,
      protocol: Array.isArray(protocols) ? protocols[0] : protocols || '',
      connectedAt: Date.now(),
      lastActivity: Date.now(),
      readyState: WebSocket.CONNECTING,
      messageCount: 0,
      bytesReceived: 0,
      bytesSent: 0,
    };

    wsConnections.set(this.connection.id, this.connection);
    this.setupListeners();
  }

  private setupListeners(): void {
    this.ws.onopen = () => {
      this.connection.readyState = WebSocket.OPEN;
    };

    this.ws.onclose = () => {
      this.connection.readyState = WebSocket.CLOSED;
    };

    this.ws.onerror = () => {
      this.connection.readyState = WebSocket.CLOSED;
    };

    this.ws.onmessage = (event) => {
      this.connection.lastActivity = Date.now();
      this.connection.messageCount++;
      this.connection.bytesReceived += event.data instanceof Blob ? event.data.size : new TextEncoder().encode(event.data).length;
    };
  }

  send(data: string | ArrayBufferLike | Blob | ArrayBufferView): void {
    if (this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(data);
      if (data instanceof Blob) {
        this.connection.bytesSent += data.size;
      } else if (typeof data === 'string') {
        this.connection.bytesSent += new TextEncoder().encode(data).length;
      } else if (data instanceof ArrayBuffer) {
        this.connection.bytesSent += data.byteLength;
      } else if (ArrayBuffer.isView(data)) {
        this.connection.bytesSent += data.byteLength;
      }
    }
  }

  close(code?: number, reason?: string): void {
    this.ws.close(code, reason);
  }

  getConnectionInfo(): WebSocketConnection {
    return { ...this.connection };
  }
}

export function createWebSocket(url: string, protocols?: string | string[]): TrackedWebSocket {
  if (!isOriginAllowed(url)) {
    throw new Error('WebSocket domain not allowed by network policy');
  }
  return new TrackedWebSocket(url, protocols);
}

export function getActiveConnections(): WebSocketConnection[] {
  return Array.from(wsConnections.values()).filter((c) => c.readyState === WebSocket.OPEN);
}

export function getConnection(id: string): WebSocketConnection | undefined {
  return wsConnections.get(id);
}

export function closeAllConnections(): void {
  for (const conn of wsConnections.values()) {
    if (conn.readyState === WebSocket.OPEN) {
      // Can't directly close from here without TrackedWebSocket reference
      // In practice, TrackedWebSocket instances would be tracked elsewhere
    }
  }
}

// Network statistics
export interface NetworkStats {
  totalRequests: number;
  completedRequests: number;
  failedRequests: number;
  averageResponseTime: number;
  activeConnections: number;
  totalBytesReceived: number;
  totalBytesSent: number;
  requestsByDomain: Record<string, number>;
}

export function getNetworkStats(): NetworkStats {
  const requests = Array.from(pendingRequests.values());
  const completed = requests.filter((r) => r.status === 'completed');
  const failed = requests.filter((r) => r.status === 'failed');
  const connections = getActiveConnections();

  const domains: Record<string, number> = {};
  for (const req of requests) {
    try {
      const domain = new URL(req.url).hostname;
      domains[domain] = (domains[domain] || 0) + 1;
    } catch {
      // Ignore
    }
  }

  return {
    totalRequests: requests.length,
    completedRequests: completed.length,
    failedRequests: failed.length,
    averageResponseTime: completed.length
      ? completed.reduce((sum, r) => sum + (r.responseTime || 0), 0) / completed.length
      : 0,
    activeConnections: connections.length,
    totalBytesReceived: connections.reduce((sum, c) => sum + c.bytesReceived, 0),
    totalBytesSent: connections.reduce((sum, c) => sum + c.bytesSent, 0),
    requestsByDomain: domains,
  };
}

export function clearRequestHistory(): void {
  pendingRequests.clear();
}