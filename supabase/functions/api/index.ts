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
import * as streams from './core/streams.ts';
import * as b2 from './core/b2.ts';

// Optional Redis (Upstash) caching for read results. Enabled when both
// UPSTASH_REDIS_REST_URL (or UPSTASH_REDIS_URL) and UPSTASH_REDIS_REST_TOKEN
// (or UPSTASH_REDIS_TOKEN) are set; otherwise a no-op.
let redisClient: { get: (key: string) => Promise<string | null>; set: (key: string, value: string, opts?: { ex?: number }) => Promise<unknown>; del: (key: string) => Promise<unknown> } | null = null;
try {
  const redisUrl = Deno.env.get('UPSTASH_REDIS_REST_URL') ?? Deno.env.get('UPSTASH_REDIS_URL');
  const redisToken = Deno.env.get('UPSTASH_REDIS_REST_TOKEN') ?? Deno.env.get('UPSTASH_REDIS_TOKEN');
  if (redisUrl && redisToken) {
    const { Redis } = await import('npm:@upstash/redis@1.34.0');
    redisClient = new Redis({ url: redisUrl, token: redisToken });
  }
} catch {
  redisClient = null;
}

function isWriteAction(fn: string): boolean {
  const action = fn.split('.')[1] ?? '';
  return /^(create|update|delete|set|remove|add|insert|upsert|patch|put|post|send|mark|toggle|reset|cancel|approve|reject|ban|unban)/i.test(action);
}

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
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-supabase-api-version',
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
  streams,
  b2,
};

// Availability check is intentionally callable before sign-in (signup form).
const PUBLIC_ACTIONS = new Set(['users.checkUsernameAvailable']);

const clerkProfileCache = new Map<string, { profile: Identity; expiresAt: number }>();
const clerkProfileInflight = new Map<string, Promise<Identity | null>>();

let jwks: ReturnType<typeof jose.createRemoteJWKSet> | null = null;
let jwksUrlChecked = false;

/**
 * Normalized Clerk issuer base URL (https://<instance>). Accepts a bare host,
 * a full URL, or a JWKS URL, because the secret is often copied from the Clerk
 * dashboard without a scheme — which used to leave JWKS unset and reject every
 * signed-in request with 401.
 */
function clerkIssuerBase() {
  const raw = (
    Deno.env.get('AUTH_THIRD_PARTY_CLERK_DOMAIN') ??
    Deno.env.get('CLERK_JWT_ISSUER_DOMAIN') ??
    Deno.env.get('CLERK_FRONTEND_API_URL') ??
    ''
  ).trim();
  if (!raw) return '';
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const url = new URL(withScheme);
    return `${url.protocol}//${url.host}`.replace(/\/$/, '');
  } catch {
    return '';
  }
}

function getJwks() {
  if (jwksUrlChecked) return jwks;
  jwksUrlChecked = true;
  const base = clerkIssuerBase();
  if (!base) return null;
  try {
    jwks = jose.createRemoteJWKSet(new URL(`${base}/.well-known/jwks.json`));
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
  const pending = clerkProfileInflight.get(subject);
  if (pending) return pending;

  const task = (async () => {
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
  })().finally(() => {
    clerkProfileInflight.delete(subject);
  });

  clerkProfileInflight.set(subject, task);
  return task;
}

async function resolveIdentity(request: Request): Promise<Identity | null> {
  const header = request.headers.get('authorization') ?? '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match) return null;
  const token = match[1].trim();
  if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)) return null;
  const keys = getJwks();
  if (!keys) {
    console.warn('[wryxhub-api] auth not configured: set AUTH_THIRD_PARTY_CLERK_DOMAIN (Clerk issuer URL)');
    return null;
  }
  try {
    // Verify the signature with Clerk JWKS, then check the issuer by hostname
    // so scheme/trailing-slash differences between the secret and the token
    // never reject a valid session.
    const { payload } = await jose.jwtVerify(token, keys, {
      algorithms: ['RS256'],
    });
    const configured = clerkIssuerBase();
    const tokenIssuer = typeof payload.iss === 'string' ? payload.iss : '';
    if (configured && tokenIssuer) {
      let tokenHost = '';
      try {
        tokenHost = new URL(tokenIssuer).host.toLowerCase();
      } catch {
        tokenHost = '';
      }
      const configuredHost = new URL(configured).host.toLowerCase();
      if (tokenHost !== configuredHost) {
        console.warn('[wryxhub-api] token issuer mismatch');
        return null;
      }
    }
    const subject =
      typeof payload.sub === 'string' && payload.sub.trim() ? payload.sub.trim() : '';
    if (!subject) return null;
    const profile = await fetchClerkProfile(subject);
    if (profile && (profile.email || profile.name)) return profile;
    const claimString = (...keys: string[]) => {
      for (const key of keys) {
        const value = (payload as Record<string, unknown>)[key];
        if (typeof value === 'string' && value.trim()) return value.trim();
      }
      return '';
    };
    const email = claimString('email', 'primary_email', 'email_address');
    const name = claimString('name', 'full_name', 'nickname', 'username');
    return { subject, email, name, nickname: name };
  } catch (error) {
    console.warn(
      '[wryxhub-api] token verification failed:',
      error instanceof Error ? error.message : 'unknown error',
    );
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
  try {
    if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
    if (request.method === 'GET') {
      return json({
        ok: true,
        service: 'wryxhub-api',
        authConfigured: Boolean(clerkIssuerBase()),
      });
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

    // Redis cache for read results (only when configured).
    const cacheKey = redisClient ? `wryx:${fn}:${JSON.stringify(actionArgs)}` : null;
    if (redisClient && cacheKey && !isWriteAction(fn)) {
      try {
        const cached = await redisClient.get(cacheKey);
        if (cached) return json({ result: JSON.parse(cached) });
      } catch {
        // Redis failure: fall through to DB.
      }
    }

    try {
      const supabase = createServiceClient();
      const ctx = createDocumentCtx(supabase, identity);
      const result = await action.handler(ctx, actionArgs);
      const normalized = result === undefined ? null : result;
      if (redisClient && cacheKey && !isWriteAction(fn)) {
        try {
          await redisClient.set(cacheKey, JSON.stringify(normalized), { ex: 30 });
        } catch {
          // Ignore cache write failures.
        }
      }
      // Invalidate module cache on writes.
      if (redisClient && isWriteAction(fn)) {
        const modulePrefix = fn.split('.')[0];
        try {
          // Best-effort: delete the exact key pattern is not supported; skip.
          void modulePrefix;
        } catch {
          // ignore
        }
      }
      return json({ result: normalized });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Request failed';
      console.warn(`[wryxhub-api] ${fn} failed:`, message);
      return json({ error: message }, 400);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Internal server error';
    console.warn('[wryxhub-api] unhandled error:', message);
    return json({ error: message }, 500);
  }
});
