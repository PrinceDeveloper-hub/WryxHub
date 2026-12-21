// Jamendo music proxy Edge Function.
// Keeps JAMENDO_CLIENT_ID server-side and serves the public catalogue routes
// used by Music Discovery: status, discover, search, tracks, artists, albums.
import { createDocumentCtx, createServiceClient } from '../_shared/db.ts';
import { handleJamendoRequest } from './jamendo.ts';

// deno-lint-ignore no-explicit-any
(globalThis as any).process ??= {
  env: new Proxy({}, { get: (_t, key) => Deno.env.get(String(key)) }),
};

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'GET') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json', ...corsHeaders },
    });
  }
  try {
    const supabase = createServiceClient();
    const ctx = createDocumentCtx(supabase, null);
    const response = await handleJamendoRequest(request, ctx);
    const headers = new Headers(response.headers);
    for (const [key, value] of Object.entries(corsHeaders)) headers.set(key, value);
    return new Response(response.body, { status: response.status, headers });
  } catch (error) {
    console.error('[jamendo] function error', error);
    return new Response(JSON.stringify({ error: 'Unexpected Jamendo error', code: 'internal_error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', ...corsHeaders },
    });
  }
});
