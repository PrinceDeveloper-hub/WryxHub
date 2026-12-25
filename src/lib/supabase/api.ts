import { getSupabaseAccessToken, supabase, supabaseKeyValue, supabaseUrlValue } from './client';
import { cacheGet, cacheSet, cacheInvalidate } from '@/utils/cache';

export class BackendApiError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = 'BackendApiError';
    this.status = status;
  }
}

/**
 * Cap simultaneous Edge Function calls from a single tab so opening a screen
 * with many live queries (doubled in React StrictMode dev) never floods one
 * Deno isolate into Cloudflare 520 / connection-reset responses.
 */
const MAX_CONCURRENT_REQUESTS = 8;
const TRANSIENT_HTTP_STATUSES = new Set([502, 503, 504, 520, 521, 522, 524]);

let activeRequests = 0;
const waitQueue: Array<() => void> = [];
const inflightReads = new Map<string, Promise<unknown>>();

function acquireSlot(): Promise<void> {
  if (activeRequests < MAX_CONCURRENT_REQUESTS) {
    activeRequests += 1;
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => {
    waitQueue.push(() => {
      activeRequests += 1;
      resolve();
    });
  });
}

function releaseSlot() {
  activeRequests = Math.max(0, activeRequests - 1);
  const next = waitQueue.shift();
  if (next) next();
}

function isRetryableError(error: unknown): boolean {
  if (error instanceof BackendApiError) {
    if (error.status && TRANSIENT_HTTP_STATUSES.has(error.status)) return true;
    const msg = error.message.toLowerCase();
    return (
      msg.includes('failed to send a request to the edge function') ||
      msg.includes('failed to fetch') ||
      msg.includes('networkerror') ||
      msg.includes('load failed')
    );
  }
  return false;
}

function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

async function runSingleInvoke<T>(
  fn: string,
  args: Record<string, unknown>,
  timeoutMs: number,
): Promise<T> {
  if (!supabase) {
    throw new BackendApiError('Supabase is not configured (VITE_SUPABASE_URL).');
  }
  await acquireSlot();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new BackendApiError(`Supabase request timed out after ${timeoutMs}ms`)),
        timeoutMs,
      );
    });
    const response = await Promise.race([
      supabase.functions.invoke('api', { body: { fn, args } }),
      timeout,
    ]);
    if (response.error) {
      let message = response.error.message || 'Request failed';
      let status: number | undefined;
      const context = (response.error as { context?: Response }).context;
      if (context) {
        status = context.status;
        try {
          const text = await context.text();
          if (text) {
            try {
              const parsed = JSON.parse(text) as { error?: string; message?: string };
              message = parsed.error || parsed.message || text;
            } catch {
              message = text;
            }
          }
        } catch {
          // keep the original error message
        }
      }
      throw new BackendApiError(message, status);
    }
    const data = response.data as { result?: T; error?: string } | null;
    if (data && typeof data === 'object' && 'error' in data && data.error) {
      throw new BackendApiError(String(data.error));
    }
    if (data && typeof data === 'object' && 'result' in data) {
      return data.result as T;
    }
    return data as T;
  } finally {
    if (timer) clearTimeout(timer);
    releaseSlot();
  }
}

/**
 * Calls one action on the `api` Edge Function. The function verifies the Clerk
 * JWT server-side, resolves the caller identity from it, and runs the action
 * with the service role. The frontend never sends its own user id.
 *
 * Read queries can pass `dedupe: true` to coalesce identical in-flight calls
 * and retry transient gateway/CORS 520 errors with jittered backoff.
 */
export async function invokeApi<T = unknown>(
  fn: string,
  args: Record<string, unknown> = {},
  options: { timeoutMs?: number; dedupe?: boolean; retries?: number; cacheMs?: number } = {},
): Promise<T> {
  if (!supabase) {
    throw new BackendApiError('Supabase is not configured (VITE_SUPABASE_URL).');
  }
  const timeoutMs = options.timeoutMs ?? 10_000;
  const dedupe = Boolean(options.dedupe);
  const cacheMs = options.cacheMs ?? (dedupe ? 15_000 : 0);
  const maxRetries = options.retries ?? (dedupe ? 2 : 0);

  const cacheKey = `${fn}:${JSON.stringify(args)}`;

  const execute = async (): Promise<T> => {
    let attempt = 0;
    while (true) {
      try {
        return await runSingleInvoke<T>(fn, args, timeoutMs);
      } catch (error) {
        if (attempt >= maxRetries || !isRetryableError(error)) {
          throw error;
        }
        attempt += 1;
        const backoff = 300 * attempt + Math.floor(Math.random() * 250);
        await sleep(backoff);
      }
    }
  };

  // Cache hit (reads only).
  if (cacheMs > 0) {
    const cached = cacheGet<T>(cacheKey);
    if (cached !== undefined) return cached;
  }

  if (!dedupe) {
    // A write: invalidate cached reads for the same module.
    const modulePrefix = fn.split('.')[0];
    cacheInvalidate(`${modulePrefix}.`);
    return execute();
  }

  const key = `${fn}:${JSON.stringify(args)}`;
  const existing = inflightReads.get(key) as Promise<T> | undefined;
  if (existing) return existing;

  const promise = execute()
    .then((result) => {
      if (cacheMs > 0) cacheSet(cacheKey, result, cacheMs);
      return result;
    })
    .finally(() => {
      inflightReads.delete(key);
    });
  inflightReads.set(key, promise);
  return promise;
}

/** Headers for raw fetch calls to public Edge Functions (Jamendo proxy, study list). */
export async function edgeHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {};
  if (supabaseKeyValue) headers.apikey = supabaseKeyValue;
  const token = await getSupabaseAccessToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

/** Base URL for a deployed Edge Function. */
export function edgeFunctionUrl(name: string): string {
  if (!supabaseUrlValue) return '';
  return `${supabaseUrlValue.replace(/\/$/, '')}/functions/v1/${name}`;
}
