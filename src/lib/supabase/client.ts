import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * WryxHub Supabase client.
 *
 * Auth stays with Clerk. When Clerk is configured, the signed-in session's
 * JWT is passed to Supabase through the `accessToken` callback below (Supabase
 * third-party auth verifies the Clerk token on every Data API / Realtime /
 * Storage call). Local on-device accounts (no Clerk) keep using localStorage
 * and do not enable the live backend.
 */

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
const supabaseKey =
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)?.trim() ?? '';

export const supabaseConfigured = Boolean(supabaseUrl && supabaseKey);
export const supabaseUrlValue = supabaseUrl;
export const supabaseKeyValue = supabaseKey;

type TokenProvider = () => Promise<string | null>;

let tokenProvider: TokenProvider | null = null;

export function registerSupabaseTokenProvider(provider: TokenProvider | null) {
  tokenProvider = provider;
}

export async function getSupabaseAccessToken(): Promise<string | null> {
  if (!tokenProvider) return null;
  try {
    return await tokenProvider();
  } catch {
    return null;
  }
}

export const supabase: SupabaseClient | null = supabaseConfigured
  ? createClient(supabaseUrl, supabaseKey, {
      accessToken: async () => (await getSupabaseAccessToken()) ?? null,
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    })
  : null;

if (!supabaseConfigured) {
  console.info(
    '[wryxhub] No VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY set — running in local-only mode (no live backend)',
  );
}
