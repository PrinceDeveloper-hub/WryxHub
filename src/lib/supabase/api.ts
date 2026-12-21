import { getSupabaseAccessToken, supabase, supabaseKeyValue, supabaseUrlValue } from './client';

export class BackendApiError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = 'BackendApiError';
    this.status = status;
  }
}

/**
 * Calls one action on the `api` Edge Function. The function verifies the Clerk
 * JWT server-side, resolves the caller identity from it, and runs the action
 * with the service role. The frontend never sends its own user id.
 */
export async function invokeApi<T = unknown>(
  fn: string,
  args: Record<string, unknown> = {},
  options: { timeoutMs?: number } = {},
): Promise<T> {
  if (!supabase) {
    throw new BackendApiError('Supabase is not configured (VITE_SUPABASE_URL).');
  }
  const timeoutMs = options.timeoutMs ?? 8000;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new BackendApiError(`Supabase request timed out after ${timeoutMs}ms`)),
      timeoutMs,
    );
  });

  try {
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
  }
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
