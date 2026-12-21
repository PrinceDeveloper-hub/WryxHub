import { mutation, query } from "../../_shared/stub.ts";
import { v } from "../../_shared/stub.ts";
import {
  assertCallParticipant,
  assertHost,
  resolveCaller,
  type SecureCtx,
} from "./lib/callSecurity.ts";

/**
 * Watch Party synchronization. Only embeddable, publicly playable sources are
 * accepted; DRM-protected/private content is deliberately out of scope.
 */

const callerArgs = {
  name: v.optional(v.string()),
  email: v.optional(v.string()),
};

type SourceKind = "youtube" | "vimeo" | "video";

type ValidatedSource = {
  kind: SourceKind;
  url: string;
  embedUrl: string;
};

function validateSource(rawUrl: string): ValidatedSource {
  const urlString = rawUrl.trim();
  let url: URL;
  try {
    url = new URL(urlString);
  } catch {
    throw new Error("Enter a valid video URL");
  }
  if (url.protocol !== "https:") throw new Error("Only HTTPS video sources are allowed");

  const host = url.hostname.toLocaleLowerCase().replace(/^www\./, "");
  const path = url.pathname.toLocaleLowerCase();

  if (
    host === "youtube.com" ||
    host === "m.youtube.com" ||
    host === "youtu.be" ||
    host === "youtube-nocookie.com"
  ) {
    const id =
      url.searchParams.get("v") ||
      (host === "youtu.be" ? path.slice(1) : path.startsWith("/embed/") ? path.slice(7) : "") ||
      "";
    if (!/^[a-z0-9_-]{6,20}$/i.test(id)) {
      throw new Error("That YouTube video cannot be embedded");
    }
    // youtube-nocookie is a server-chosen host; the raw input URL is never
    // rendered directly in an iframe.
    return {
      kind: "youtube",
      url: urlString,
      embedUrl: `https://www.youtube-nocookie.com/embed/${id}?enablejsapi=1&playsinline=1`,
    };
  }

  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const id = path.split("/").filter(Boolean).pop() ?? "";
    if (!/^\d+$/.test(id)) throw new Error("That Vimeo video cannot be embedded");
    return {
      kind: "vimeo",
      url: urlString,
      embedUrl: `https://player.vimeo.com/video/${id}?api=1&title=0&byline=0&portrait=0`,
    };
  }

  if (/\.(mp4|webm|ogg|m4v)$/i.test(path)) {
    return { kind: "video", url: urlString, embedUrl: urlString };
  }

  throw new Error("Use a YouTube, Vimeo, or direct MP4/WebM video URL");
}

async function findCall(ctx: { db: import("../../_shared/stub.ts").QueryCtx["db"] }, clientKey: string) {
  return await ctx.db
    .query("callRooms")
    .withIndex("by_client_key", (q) => q.eq("clientKey", clientKey))
    .unique();
}

async function findParty(
  ctx: { db: import("../../_shared/stub.ts").QueryCtx["db"] },
  clientKey: string,
) {
  return await ctx.db
    .query("watchParties")
    .withIndex("by_client_key", (q) => q.eq("clientKey", clientKey))
    .unique();
}

async function assertController(
  ctx: SecureCtx,
  clientKey: string,
  identity: { name?: string; email?: string },
) {
  const call = await findCall(ctx, clientKey);
  if (!call || call.status === "ended") throw new Error("Call is not active");
  const caller = await resolveCaller(ctx, identity);
  if (!caller) throw new Error("You must be signed in to control Watch Party");
  const { participant } = await assertCallParticipant(ctx, call._id, caller);
  assertHost(caller, call.startedBy, participant.role);
  return { call, caller };
}

export const get = query({
  args: { clientKey: v.string(), ...callerArgs },
  handler: async (ctx, args) => {
    const caller = await resolveCaller(ctx, args);
    if (!caller) return null;
    const call = await findCall(ctx, args.clientKey);
    if (!call) return null;
    try {
      await assertCallParticipant(ctx, call._id, caller);
    } catch {
      return null;
    }
    return await findParty(ctx, args.clientKey);
  },
});

export const create = mutation({
  args: {
    clientKey: v.string(),
    sourceUrl: v.string(),
    sourceTitle: v.optional(v.string()),
    ...callerArgs,
  },
  handler: async (ctx, args) => {
    const caller = await resolveCaller(ctx, args);
    if (!caller) throw new Error("You must be signed in to start Watch Party");
    const call = await findCall(ctx, args.clientKey);
    if (!call || call.status === "ended") throw new Error("Call is not active");
    const { participant } = await assertCallParticipant(ctx, call._id, caller);
    assertHost(caller, call.startedBy, participant.role);

    const source = validateSource(args.sourceUrl);
    const existing = await findParty(ctx, args.clientKey);
    const now = Date.now();
    if (existing) {
      await ctx.db.patch(existing._id, {
        sourceUrl: source.url,
        embedUrl: source.embedUrl,
        sourceKind: source.kind,
        sourceTitle: (args.sourceTitle ?? "Watch Party").slice(0, 120),
        isPlaying: false,
        positionSeconds: 0,
        playbackRate: 1,
        status: "active",
        hostEmail: caller.email,
        hostName: caller.name,
        updatedByEmail: caller.email,
        updatedAt: now,
        endedAt: undefined,
      });
      return existing._id;
    }
    return await ctx.db.insert("watchParties", {
      clientKey: args.clientKey,
      callRoomId: call._id,
      hostEmail: caller.email,
      hostName: caller.name,
      controllers: [],
      sourceUrl: source.url,
      embedUrl: source.embedUrl,
      sourceKind: source.kind,
      sourceTitle: (args.sourceTitle ?? "Watch Party").slice(0, 120),
      isPlaying: false,
      positionSeconds: 0,
      playbackRate: 1,
      status: "active",
      updatedByEmail: caller.email,
      updatedAt: now,
    });
  },
});

export const control = mutation({
  args: {
    clientKey: v.string(),
    isPlaying: v.optional(v.boolean()),
    positionSeconds: v.optional(v.number()),
    playbackRate: v.optional(v.number()),
    sourceUrl: v.optional(v.string()),
    sourceTitle: v.optional(v.string()),
    ...callerArgs,
  },
  handler: async (ctx, args) => {
    const caller = await resolveCaller(ctx, args);
    if (!caller) throw new Error("You must be signed in to control Watch Party");
    const call = await findCall(ctx, args.clientKey);
    if (!call || call.status === "ended") throw new Error("Call is not active");
    const { participant } = await assertCallParticipant(ctx, call._id, caller);
    const isHost =
      participant.role === "host" ||
      (call.startedBy || "").toLocaleLowerCase() === caller.name.toLocaleLowerCase();
    if (!isHost) throw new Error("Only the host can control Watch Party");

    const party = await findParty(ctx, args.clientKey);
    if (!party || party.status === "ended") throw new Error("Watch Party is not active");

    const source = args.sourceUrl ? validateSource(args.sourceUrl) : null;
    const rate = args.playbackRate === undefined ? undefined : Math.min(Math.max(args.playbackRate, 0.25), 2);
    const position =
      args.positionSeconds === undefined
        ? undefined
        : Math.max(Math.round(args.positionSeconds), 0);

    await ctx.db.patch(party._id, {
      ...(source
        ? { sourceUrl: source.url, embedUrl: source.embedUrl, sourceKind: source.kind }
        : {}),
      ...(args.sourceTitle ? { sourceTitle: args.sourceTitle.slice(0, 120) } : {}),
      ...(args.isPlaying === undefined ? {} : { isPlaying: args.isPlaying }),
      ...(position === undefined ? {} : { positionSeconds: position }),
      ...(rate === undefined ? {} : { playbackRate: rate }),
      updatedByEmail: caller.email,
      updatedAt: Date.now(),
    });
    return party._id;
  },
});

export const end = mutation({
  args: { clientKey: v.string(), ...callerArgs },
  handler: async (ctx, args) => {
    await assertController(ctx, args.clientKey, args);
    const party = await findParty(ctx, args.clientKey);
    if (party) {
      await ctx.db.patch(party._id, {
        status: "ended",
        isPlaying: false,
        endedAt: Date.now(),
        updatedAt: Date.now(),
      });
    }
  },
});
