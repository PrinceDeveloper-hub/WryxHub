// WryxHub API Edge Function.
// Verifies the Clerk session JWT, resolves the caller identity from verified
// claims, then runs the requested backend action against PostgreSQL with the
// service role. Clients never hold the service role key and never choose their
// own user id.
import * as jose from 'jsr:@panva/jose@6';
import {
  createDocumentCtx,
  createServiceClient,
  type Identity,
} from '../_shared/db.ts';
import * as users from './core/users.ts';
import * as friends from './core/friends.ts';
import * as inbox from './core/inbox.ts';
import * as chat from './core/chat.ts';
import * as calls from './core/calls.ts';
import * as signaling from './core/signaling.ts';
import * as voiceChannels from './core/voiceChannels.ts';
import * as watchParty from './core/watchParty.ts';
import * as music from './core/music.ts';
import * as parties from './core/parties.ts';
import * as admin from './core/admin.ts';
import * as study from './core/study.ts';
import * as files from './core/files.ts';
import * as workspace from './core/workspace.ts';
import * as emails from './core/emails.ts';

// Deno -> process.env shim for ported handlers that read deployment secrets.
// deno-lint-ignore no-explicit-any
(globalThis as any).process ??= {
  env: new Proxy(
    {},
    {
      get: (_target, key) => Deno.env.get(String(key)),
    },
  ),
};

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const MODULES: Record<string, Record<string, { handler: (ctx: unknown, args: unknown) => unknown }>> = {
  users,
  friends,
  inbox,
  chat,
  calls,
  signaling,
  voiceChannels,
  watchParty,
  music,
  parties,
  admin,
  study,
  files,
  workspace,
  emails,
};

// Availability check is intentionally callable before sign-in (signup form).
const PUBLIC_ACTIONS = new Set(['users.checkUsernameAvailable']);

const clerkProfileCache = new Map<string, { profile: Identity; expiresAt: number }>();

let jwks: ReturnType<typeof jose.createRemoteJWKSet> | null = null;
let jwksUrlChecked = false;

function getJwks() {
  if (jwksUrlChecked) return jwks;
  jwksUrlChecked = true;
  const raw =
    Deno.env.get('AUTH_THIRD_PARTY_CLERK_DOMAIN') ??
    Deno.env.get('CLERK_JWT_ISSUER_DOMAIN') ??
    Deno.env.get('CLERK_FRONTEND_API_URL') ??
    '';
  if (!raw) return null;
  try {
    const url = raw.includes('/.well-known/jwks.json')
      ? raw
      : `${raw.replace(/\/$/, '')}/.well-known/jwks.json`;
    jwks = jose.createRemoteJWKSet(new URL(url));
  } catch {
    jwks = null;
  }
  return jwks;
}

async function fetchClerkProfile(subject: string): Promise<Identity | null> {
  const secret = Deno.env.get('CLERK_SECRET_KEY');
  if (!secret) return null;
  const cached = clerkProfileCache.get(subject);
  if (cached && cached.expiresAt > Date.now()) return cached.profile;
  try {
    const response = await fetch(`https://api.clerk.com/v1/users/${encodeURIComponent(subject)}`, {
      headers: { Authorization: `Bearer ${secret}` },
    });
    if (!response.ok) return null;
    const data = (await response.json()) as {
      first_name?: string | null;
      last_name?: string | null;
      username?: string | null;
      primary_email_address_id?: string | null;
      email_addresses?: Array<{ id: string; email_address: string }>;
    };
    const primary = data.email_addresses?.find(
      (entry) => entry.id === data.primary_email_address_id,
    );
    const name =
      [data.first_name, data.last_name].filter(Boolean).join(' ').trim() ||
      data.username ||
      '';
    const profile: Identity = {
      subject,
      email: primary?.email_address ?? '',
      name,
      nickname: data.username ?? name,
    };
    clerkProfileCache.set(subject, { profile, expiresAt: Date.now() + 5 * 60 * 1000 });
    return profile;
  } catch {
    return null;
  }
}

async function resolveIdentity(request: Request): Promise<Identity | null> {
  const header = request.headers.get('authorization') ?? '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match) return null;
  const token = match[1].trim();
  if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)) return null;
  const keys = getJwks();
  if (!keys) return null;
  try {
    const jwksRaw =
      Deno.env.get('AUTH_THIRD_PARTY_CLERK_DOMAIN') ??
      Deno.env.get('CLERK_JWT_ISSUER_DOMAIN') ??
      Deno.env.get('CLERK_FRONTEND_API_URL') ??
      '';
    const issuer = jwksRaw.replace(/\/\.well-known\/jwks\.json$/i, '').replace(/\/$/, '');
    const { payload } = await jose.jwtVerify(token, keys, {
      algorithms: ['RS256'],
      ...(issuer ? { issuer } : {}),
    });
    const subject =
      typeof payload.sub === 'string' && payload.sub.trim() ? payload.sub.trim() : '';
    if (!subject) return null;
    const profile = await fetchClerkProfile(subject);
    if (profile) return profile;
    const email =
      typeof payload.email === 'string'
        ? payload.email
        : typeof payload.primary_email === 'string'
          ? payload.primary_email
          : '';
    const name =
      typeof payload.name === 'string'
        ? payload.name
        : typeof payload.nickname === 'string'
          ? payload.nickname
          : '';
    return { subject, email, name, nickname: name };
  } catch {
    return null;
  }
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...corsHeaders },
  });
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method === 'GET') {
    return json({ ok: true, service: 'wryxhub-api' });
  }
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  let body: { fn?: string; args?: Record<string, unknown> };
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid JSON body' }, 400);
  }

  const fn = typeof body.fn === 'string' ? body.fn : '';
  const actionArgs = body.args && typeof body.args === 'object' ? body.args : {};
  const [moduleName, actionName] = fn.split('.');
  const mod = moduleName ? MODULES[moduleName] : undefined;
  const action = mod && actionName ? mod[actionName] : undefined;
  if (!action || typeof action.handler !== 'function') {
    return json({ error: `Unknown action: ${fn}` }, 404);
  }

  const identity = await resolveIdentity(request);
  if (!identity && !PUBLIC_ACTIONS.has(fn)) {
    return json({ error: 'You must be signed in.' }, 401);
  }

  try {
    const supabase = createServiceClient();
    const ctx = createDocumentCtx(supabase, identity);
    const result = await action.handler(ctx, actionArgs);
    return json({ result: result === undefined ? null : result });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Request failed';
    console.warn(`[wryxhub-api] ${fn} failed:`, message);
    return json({ error: message }, 400);
  }
});
