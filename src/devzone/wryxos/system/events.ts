//! WryxOS System Event Bus
//!
//! A small, validated publish/subscribe + request/response bus used for
//! inter-process communication between applications and system services.
//!
//! Channels are namespaced (`scope:name`, e.g. `app:terminal:message`) and
//! payloads must be JSON-serialisable and bounded in size, so one misbehaving
//! consumer cannot corrupt the system or exhaust memory. Listener errors are
//! isolated per subscriber.

export interface SystemEvent<T = unknown> {
  id: string;
  channel: string;
  source: string;
  payload: T;
  timestamp: number;
  correlationId?: string;
}

export type EventListener<T = unknown> = (event: SystemEvent<T>) => void;

export interface RequestMeta {
  channel: string;
  source: string;
  event: SystemEvent<unknown>;
}

export type RequestHandler = (payload: unknown, meta: RequestMeta) => unknown | Promise<unknown>;

export interface PublishOptions {
  source?: string;
  correlationId?: string;
}

export interface EventBusStats {
  published: number;
  delivered: number;
  rejected: number;
  dropped: number;
  activeSubscriptions: number;
  activeResponders: number;
  pendingRequests: number;
  historySize: number;
}

export interface EventHistoryQuery {
  channel?: string;
  since?: number;
  limit?: number;
}

const CHANNEL_SEGMENT = /^[a-z0-9][a-z0-9_.-]*$/i;
const PATTERN_SEGMENT = /^(?:\*{1,2}|[a-z0-9][a-z0-9_.-]*)$/;
const MAX_PAYLOAD_CHARS = 256 * 1024;
const MAX_HISTORY = 200;
const MAX_SUBSCRIPTIONS = 512;
const MAX_RESPONDERS = 128;
const MAX_REQUEST_TIMEOUT_MS = 30_000;
const RESPONSE_PREFIX = 'system:response:';

let idCounter = 0;

function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now()}-${idCounter}`;
}

/** Validate a concrete channel name (no wildcards). */
export function isValidChannel(channel: string): boolean {
  if (typeof channel !== 'string' || channel.length === 0 || channel.length > 160) return false;
  const segments = channel.split(':');
  if (segments.length < 2) return false;
  return segments.every((segment) => CHANNEL_SEGMENT.test(segment));
}

/** Validate a subscription pattern; `*` matches one segment, `**` matches the rest. */
export function isValidPattern(pattern: string): boolean {
  if (typeof pattern !== 'string' || pattern.length === 0 || pattern.length > 160) return false;
  const segments = pattern.split(':');
  if (segments.length < 1) return false;
  let sawDoubleStar = false;
  for (const segment of segments) {
    if (!PATTERN_SEGMENT.test(segment)) return false;
    if (segment === '**') {
      if (sawDoubleStar) return false;
      sawDoubleStar = true;
    } else if (sawDoubleStar) {
      // `**` must be the final segment.
      return false;
    }
  }
  return true;
}

export function matchChannel(pattern: string, channel: string): boolean {
  if (!isValidPattern(pattern) || !isValidChannel(channel)) return false;
  const patternSegments = pattern.split(':');
  const channelSegments = channel.split(':');

  for (let index = 0; index < patternSegments.length; index++) {
    const segment = patternSegments[index];
    if (segment === '**') return true;
    if (index >= channelSegments.length) return false;
    if (segment === '*') continue;
    if (segment !== channelSegments[index]) return false;
  }

  return patternSegments.length === channelSegments.length;
}

export function assertValidChannel(channel: string): void {
  if (!isValidChannel(channel)) {
    throw new Error(`Invalid event channel: "${channel}" (expected scope:name)`);
  }
}

export function assertValidPattern(pattern: string): void {
  if (!isValidPattern(pattern)) {
    throw new Error(`Invalid event pattern: "${pattern}"`);
  }
}

/**
 * Confirm a payload is JSON-serialisable and within the size budget. Returns
 * the serialised form (used for size accounting) or throws a descriptive error.
 */
export function validatePayload(payload: unknown): string {
  if (payload === undefined) {
    throw new Error('Event payload cannot be undefined');
  }
  let serialised: string | undefined;
  try {
    serialised = JSON.stringify(payload);
  } catch {
    throw new Error('Event payload must be JSON-serialisable');
  }
  if (serialised === undefined) {
    throw new Error('Event payload must be JSON-serialisable');
  }
  if (serialised.length > MAX_PAYLOAD_CHARS) {
    throw new Error(`Event payload exceeds ${MAX_PAYLOAD_CHARS} characters`);
  }
  return serialised;
}

interface Subscription {
  id: number;
  pattern: string;
  listener: EventListener;
}

interface Responder {
  id: number;
  pattern: string;
  handler: RequestHandler;
}

interface PendingRequest {
  channel: string;
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
  unsubscribe: () => void;
}

export class SystemEventBus {
  private subscriptions = new Map<number, Subscription>();
  private responders = new Map<number, Responder>();
  private pending = new Map<string, PendingRequest>();
  private history: SystemEvent[] = [];
  private nextSubscriptionId = 1;
  private nextResponderId = 1;
  private counters = { published: 0, delivered: 0, rejected: 0, dropped: 0 };

  subscribe<T = unknown>(pattern: string, listener: EventListener<T>): () => void {
    assertValidPattern(pattern);
    if (typeof listener !== 'function') throw new Error('Listener must be a function');
    if (this.subscriptions.size >= MAX_SUBSCRIPTIONS) {
      throw new Error(`Event bus subscription limit (${MAX_SUBSCRIPTIONS}) reached`);
    }
    const id = this.nextSubscriptionId++;
    this.subscriptions.set(id, {
      id,
      pattern,
      listener: listener as EventListener,
    });
    return () => {
      this.subscriptions.delete(id);
    };
  }

  handle(pattern: string, handler: RequestHandler): () => void {
    assertValidPattern(pattern);
    if (typeof handler !== 'function') throw new Error('Handler must be a function');
    if (this.responders.size >= MAX_RESPONDERS) {
      throw new Error(`Event bus responder limit (${MAX_RESPONDERS}) reached`);
    }
    const id = this.nextResponderId++;
    this.responders.set(id, { id, pattern, handler });
    return () => {
      this.responders.delete(id);
    };
  }

  publish<T = unknown>(channel: string, payload: T, options: PublishOptions = {}): SystemEvent<T> {
    assertValidChannel(channel);
    validatePayload(payload);

    const event: SystemEvent<T> = {
      id: nextId('evt'),
      channel,
      source: options.source ?? 'system',
      payload,
      timestamp: Date.now(),
      correlationId: options.correlationId,
    };

    this.counters.published += 1;
    this.history.push(event as SystemEvent);
    if (this.history.length > MAX_HISTORY) {
      this.history.splice(0, this.history.length - MAX_HISTORY);
    }

    let delivered = false;
    for (const subscription of Array.from(this.subscriptions.values())) {
      if (!matchChannel(subscription.pattern, channel)) continue;
      delivered = true;
      try {
        subscription.listener(event);
        this.counters.delivered += 1;
      } catch {
        this.counters.rejected += 1;
      }
    }

    if (!delivered) this.counters.dropped += 1;

    // Request/response routing (skip the internal response namespace so a
    // catch-all responder can never answer its own replies).
    if (event.correlationId && !channel.startsWith(RESPONSE_PREFIX)) {
      this.dispatchToResponder(event);
    }

    return event;
  }

  private dispatchToResponder(event: SystemEvent): void {
    const responder = Array.from(this.responders.values()).find((candidate) =>
      matchChannel(candidate.pattern, event.channel),
    );
    if (!responder) return;

    const responseChannel = `${RESPONSE_PREFIX}${event.correlationId}`;
    void (async () => {
      try {
        const data = await responder.handler(event.payload, {
          channel: event.channel,
          source: event.source,
          event,
        });
        this.publish(responseChannel, { ok: true, data }, { source: 'system' });
      } catch (error) {
        this.publish(
          responseChannel,
          { ok: false, error: error instanceof Error ? error.message : String(error) },
          { source: 'system' },
        );
      }
    })();
  }

  private hasResponder(channel: string): boolean {
    for (const responder of this.responders.values()) {
      if (matchChannel(responder.pattern, channel)) return true;
    }
    return false;
  }

  request<T = unknown>(
    channel: string,
    payload: unknown,
    timeoutMs = 5000,
  ): Promise<T> {
    assertValidChannel(channel);
    validatePayload(payload);

    if (!this.hasResponder(channel)) {
      return Promise.reject(new Error(`No handler registered for channel: ${channel}`));
    }

    const correlationId = nextId('req');
    const responseChannel = `${RESPONSE_PREFIX}${correlationId}`;
    const boundedTimeout = Math.max(1, Math.min(MAX_REQUEST_TIMEOUT_MS, Math.round(timeoutMs)));

    return new Promise<T>((resolve, reject) => {
      let unsubscribe = () => {};
      const timer = setTimeout(() => {
        this.pending.delete(correlationId);
        unsubscribe();
        reject(new Error(`Request timed out after ${boundedTimeout}ms: ${channel}`));
      }, boundedTimeout);

      unsubscribe = this.subscribe<{ ok: boolean; data?: T; error?: string }>(
        responseChannel,
        (event) => {
          const pending = this.pending.get(correlationId);
          if (!pending) return;
          this.pending.delete(correlationId);
          clearTimeout(pending.timer);
          pending.unsubscribe();
          if (event.payload.ok) {
            pending.resolve(event.payload.data);
          } else {
            pending.reject(new Error(event.payload.error ?? 'Request failed'));
          }
        },
      );

      this.pending.set(correlationId, {
        channel,
        resolve: resolve as (value: unknown) => void,
        reject,
        timer,
        unsubscribe,
      });

      try {
        this.publish(channel, payload, { source: 'system', correlationId });
      } catch (error) {
        this.pending.delete(correlationId);
        clearTimeout(timer);
        unsubscribe();
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  }

  getHistory(query: EventHistoryQuery = {}): SystemEvent[] {
    const limit = Math.max(1, Math.min(MAX_HISTORY, query.limit ?? 100));
    return this.history
      .filter((event) => {
        if (query.channel && !matchChannel(query.channel, event.channel)) return false;
        if (query.since !== undefined && event.timestamp < query.since) return false;
        return true;
      })
      .slice(-limit);
  }

  clearHistory(): void {
    this.history = [];
  }

  getStats(): EventBusStats {
    return {
      ...this.counters,
      activeSubscriptions: this.subscriptions.size,
      activeResponders: this.responders.size,
      pendingRequests: this.pending.size,
      historySize: this.history.length,
    };
  }

  /** Reject all in-flight requests and remove every listener (tests/destroy). */
  reset(): void {
    for (const [correlationId, pending] of this.pending.entries()) {
      clearTimeout(pending.timer);
      pending.unsubscribe();
      pending.reject(new Error('Event bus reset'));
      this.pending.delete(correlationId);
    }
    this.subscriptions.clear();
    this.responders.clear();
    this.history = [];
    this.counters = { published: 0, delivered: 0, rejected: 0, dropped: 0 };
  }
}

export const eventBus = new SystemEventBus();
