import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { api } from "./_generated/api";
import { jamendoGet } from "./jamendo";

/**
 * REST surface for the separated pages. Every zone and every page has its own
 * endpoint, so data fetching, permissions and state stay decoupled.
 *
 * Served at `https://<deployment>.convex.site` (NOT `.convex.cloud`), for
 * example `https://happy-animal-123.convex.site/api/inbox`.
 *
 * `httpRouter` matches by prefix, not by pattern, so the zone id is read from
 * the URL inside one dispatcher per method instead of one route per zone.
 */

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...CORS_HEADERS },
  });
}

function notImplemented(what: string) {
  return json({ error: "not_implemented", detail: `${what} is not wired yet.` }, 501);
}

/** `/api/zones/general/messages?limit=50` -> ['api','zones','general','messages'] */
function parts(request: Request) {
  const url = new URL(request.url);
  return { url, segments: url.pathname.split("/").filter(Boolean) };
}

const http = httpRouter();

// ---------------------------------------------------------------- preflight
http.route({
  pathPrefix: "/api/",
  method: "OPTIONS",
  handler: httpAction(async () => new Response(null, { status: 204, headers: CORS_HEADERS })),
});

// ------------------------------------------------------------------- pages
http.route({
  path: "/api/overview",
  method: "GET",
  handler: httpAction(async (ctx) => {
    const [zones, threads, unread] = await Promise.all([
      ctx.runQuery(api.chat.listZones, {}),
      ctx.runQuery(api.inbox.listThreads, {}),
      ctx.runQuery(api.inbox.unreadCount, {}),
    ]);
    return json({ zones, inboxThreads: threads.length, unread });
  }),
});

http.route({
  path: "/api/inbox",
  method: "GET",
  handler: httpAction(async (ctx) => json({ threads: await ctx.runQuery(api.inbox.listThreads, {}) })),
});

http.route({
  path: "/api/inbox",
  method: "PATCH",
  handler: httpAction(async (ctx, request) => {
    const body = (await request.json().catch(() => null)) as {
      threadId?: string;
      muted?: boolean;
    } | null;
    if (!body?.threadId) return json({ error: "threadId is required" }, 400);
    if (typeof body.muted === "boolean") {
      await ctx.runMutation(api.inbox.setMuted, {
        threadExternalId: body.threadId,
        muted: body.muted,
      });
    } else {
      await ctx.runMutation(api.inbox.markRead, { threadExternalId: body.threadId });
    }
    return json({ ok: true });
  }),
});

http.route({
  path: "/api/discover",
  method: "GET",
  handler: httpAction(async (ctx) => json({ crews: await ctx.runQuery(api.chat.listCrews, {}) })),
});

http.route({
  path: "/api/crew",
  method: "GET",
  handler: httpAction(async (ctx) => json({ crews: await ctx.runQuery(api.chat.listCrews, {}) })),
});

http.route({
  path: "/api/crew",
  method: "POST",
  handler: httpAction(async () => notImplemented("Crew creation")),
});

http.route({
  path: "/api/streams",
  method: "GET",
  handler: httpAction(async () => json({ streams: [], replays: [] })),
});

http.route({
  path: "/api/music",
  method: "GET",
  handler: httpAction(async () => json({ tracks: [] })),
});

// Jamendo music integration. All logic lives in convex/jamendo.ts; this is the
// only hook into the existing router.
http.route({
  pathPrefix: "/api/music/jamendo/",
  method: "GET",
  handler: jamendoGet,
});

http.route({
  path: "/api/settings",
  method: "GET",
  handler: httpAction(async () => json({ settings: null })),
});

http.route({
  path: "/api/settings",
  method: "PATCH",
  handler: httpAction(async () => notImplemented("User settings")),
});

http.route({
  path: "/api/admin",
  method: "GET",
  handler: httpAction(async (ctx) => json(await ctx.runQuery(api.admin.getAdminData, {}))),
});

http.route({
  path: "/api/admin",
  method: "POST",
  handler: httpAction(async () => notImplemented("Admin actions")),
});

// -------------------------------------------------------------- zone reads
http.route({
  pathPrefix: "/api/zones/",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const { segments, url } = parts(request);
    const zoneId = segments[2] ? decodeURIComponent(segments[2]) : "";
    const leaf = segments[3] ?? "";
    const isMessageFeed = leaf === "messages" && segments.length === 4;

    if (isMessageFeed) {
      const channelId = url.searchParams.get("channel") ?? undefined;
      const limit = Number(url.searchParams.get("limit") ?? 200);
      const messages = await ctx.runQuery(api.chat.listMessages, {
        zoneId,
        channelId,
        limit: Number.isFinite(limit) ? limit : 200,
      });
      return json({ zoneId, messages });
    }

    // /api/zones/study/files
    if (zoneId === "study" && leaf === "files") {
      const files = await ctx.runQuery(api.study.listStudyFiles, {
        zoneSlug: url.searchParams.get("zone") ?? undefined,
      });
      return json({ files });
    }

    // /api/zones/gaming/parties
    if (zoneId === "gaming" && leaf === "parties") {
      return json({ parties: [] });
    }

    // /api/zones/<id>/settings
    if (leaf === "settings") {
      const zones = await ctx.runQuery(api.chat.listZones, {});
      const zone = zones.find((row) => row.externalId === zoneId);
      if (!zone) return json({ error: "zone_not_found" }, 404);
      return json({ zoneId, zone });
    }

    return json({ error: "not_found" }, 404);
  }),
});

http.route({
  pathPrefix: "/api/zones/",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const { segments } = parts(request);
    const zoneId = segments[2] ? decodeURIComponent(segments[2]) : "";
    const leaf = segments[3] ?? "";

    if (leaf === "messages" && segments.length === 4) {
      const body = (await request.json().catch(() => null)) as {
        channelId?: string;
        text?: string;
        authorName?: string;
        authorAvatar?: string;
        timestamp?: string;
      } | null;
      if (!body?.text?.trim() || !body.authorName) {
        return json({ error: "text and authorName are required" }, 400);
      }
      const id = await ctx.runMutation(api.chat.sendMessage, {
        zoneId,
        channelId: body.channelId ?? "general",
        authorName: body.authorName,
        authorAvatar: body.authorAvatar,
        text: body.text,
        timestamp: body.timestamp,
      });
      return json({ id }, 201);
    }

    if (zoneId === "dev" && leaf === "wryxos" && segments[4] === "init") {
      return json({
        ok: true,
        module: "/wryxos_web.wasm",
        exports: ["wryx_init", "wryx_render", "wryx_out_ptr", "wryx_alloc", "wryx_dealloc"],
      });
    }

    if (zoneId === "gaming" && leaf === "parties") {
      return notImplemented("Gaming party creation");
    }

    if (zoneId === "study" && leaf === "ai-tutor") {
      return notImplemented("AI Tutor over HTTP");
    }

    return json({ error: "not_found" }, 404);
  }),
});

// ------------------------------------------------------------ zone writes
http.route({
  pathPrefix: "/api/zones/",
  method: "PATCH",
  handler: httpAction(async (_ctx, request) => {
    const { segments } = parts(request);
    const leaf = segments[3] ?? "";
    if (leaf === "settings") return notImplemented("Zone settings");
    return json({ error: "not_found" }, 404);
  }),
});

export default http;
