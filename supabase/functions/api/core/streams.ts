import { mutation, query } from "../../_shared/stub.ts";
import { v } from "../../_shared/stub.ts";
import { resolveCaller } from "./lib/callSecurity.ts";

/**
 * WryxHub Streams & Replays backend module.
 *
 * Isolated from Party tables (call_rooms/call_participants/call_signals) and
 * Party signaling. A separate Realtime clientKey scope `stream-<external_id>`
 * carries WebRTC SDP/ICE signaling through `stream_signals`.
 *
 * All writes run server-side with the service role after verifying the Clerk
 * JWT. Clients never choose their own user id and never hold write access.
 */

const callerArgs = {
  name: v.optional(v.string()),
  email: v.optional(v.string()),
};

const MAX_VIEWERS_DEFAULT = 20;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX = 30;

type WriteCtx = { db: import("../../_shared/stub.ts").MutationCtx["db"] };

function toRoomName(clientKey: string) {
  const safeKey = clientKey.toLowerCase().replace(/[^a-z0-9-]/g, "-");
  return `wryxhub-stream-${safeKey}`.slice(0, 64);
}

function now() {
  return Date.now();
}

/** Count joined viewer slots for a stream through the document adapter. */
async function countJoinedViewers(
  ctx: WriteCtx,
  externalId: string,
): Promise<number> {
  const rows = await ctx.db
    .query("streamViewers")
    .withIndex("by_stream_status", (q) =>
      q.eq("streamId", externalId).eq("status", "joined"),
    )
    .collect();
  return rows.length;
}

/** Rate limit: reject if the user has too many of `action` in the window. */
async function enforceRateLimit(
  ctx: WriteCtx,
  userId: string | undefined,
  action: string,
): Promise<void> {
  if (!userId) return;
  const cutoff = now() - RATE_LIMIT_WINDOW_MS;
  const rows = await ctx.db
    .query("streamRateLimits")
    .withIndex("by_user_action_created", (q) =>
      q.eq("userId", userId).eq("action", action),
    )
    .collect();
  const recent = rows.filter((row) => Number(row.createdAt ?? 0) >= cutoff);
  if (recent.length >= RATE_LIMIT_MAX) {
    throw new Error(`Too many ${action} requests. Try again shortly.`);
  }
  await ctx.db.insert("streamRateLimits", {
    userId,
    action,
    createdAt: now(),
  });
}

function streamDocToRoom(doc: Record<string, unknown>) {
  return {
    id: doc._id,
    externalId: doc.externalId,
    title: doc.title,
    description: doc.description,
    category: doc.category,
    status: doc.status,
    startedBy: doc.startedBy,
    startedByName: doc.startedByName,
    startedByEmail: doc.startedByEmail,
    startedAt: doc.startedAt,
    endedAt: doc.endedAt,
    viewerCount: doc.viewerCount,
    maxViewers: doc.maxViewers,
    thumbnailUrl: doc.thumbnailUrl,
    clientKey: doc.clientKey,
    webrtcRoomName: doc.webrtcRoomName,
    recordingEnabled: doc.recordingEnabled,
    recordingPeerId: doc.recordingPeerId,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export const listLiveStreams = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db
      .query("streamRooms")
      .withIndex("by_status", (q) => q.eq("status", "live"))
      .collect();
    return rows.map(streamDocToRoom);
  },
});

export const getStream = query({
  args: { externalId: v.string(), ...callerArgs },
  handler: async (ctx, args) => {
    const caller = await resolveCaller(ctx, args);
    if (!caller) return null;
    const row = await ctx.db
      .query("streamRooms")
      .withIndex("by_external_id", (q) => q.eq("externalId", args.externalId))
      .unique();
    if (!row) return null;
    return streamDocToRoom(row);
  },
});

export const createStream = mutation({
  args: {
    externalId: v.string(),
    title: v.string(),
    description: v.optional(v.string()),
    category: v.optional(v.string()),
    thumbnailUrl: v.optional(v.string()),
    maxViewers: v.optional(v.number()),
    recordingEnabled: v.optional(v.boolean()),
    clientKey: v.optional(v.string()),
    webrtcRoomName: v.optional(v.string()),
    ...callerArgs,
  },
  handler: async (ctx, args) => {
    const caller = await resolveCaller(ctx, args);
    if (!caller) throw new Error("You must be signed in to start a stream");
    await enforceRateLimit(ctx, caller.userId, "create_stream");

    const existing = await ctx.db
      .query("streamRooms")
      .withIndex("by_external_id", (q) => q.eq("externalId", args.externalId))
      .unique();
    if (existing) {
      // Idempotent re-open: patch an ended stream back to live.
      if (existing.status === "live") {
        return streamDocToRoom(existing);
      }
      await ctx.db.patch(existing._id, {
        status: "live",
        endedAt: undefined,
        title: args.title,
        description: args.description ?? existing.description,
        category: args.category ?? existing.category,
        thumbnailUrl: args.thumbnailUrl ?? existing.thumbnailUrl,
        recordingEnabled: args.recordingEnabled ?? existing.recordingEnabled,
        updatedAt: now(),
      });
      return streamDocToRoom(
        await ctx.db
          .query("streamRooms")
          .withIndex("by_external_id", (q) => q.eq("externalId", args.externalId))
          .unique(),
      );
    }

    const clientKey = args.clientKey?.trim() || `stream-${args.externalId}`;
    const maxViewers = args.maxViewers ?? MAX_VIEWERS_DEFAULT;
    const id = await ctx.db.insert("streamRooms", {
      externalId: args.externalId,
      title: args.title,
      description: args.description,
      category: args.category,
      status: "live",
      startedBy: caller.userId ?? caller.name,
      startedByName: caller.name,
      startedByEmail: caller.email,
      startedAt: now(),
      viewerCount: 0,
      maxViewers,
      thumbnailUrl: args.thumbnailUrl,
      clientKey,
      webrtcRoomName: args.webrtcRoomName ?? toRoomName(clientKey),
      recordingEnabled: args.recordingEnabled ?? false,
      recordingPeerId: null,
      createdAt: now(),
      updatedAt: now(),
    });
    return streamDocToRoom(await ctx.db.get(id));
  },
});

export const endStream = mutation({
  args: { externalId: v.string(), ...callerArgs },
  handler: async (ctx, args) => {
    const caller = await resolveCaller(ctx, args);
    if (!caller) throw new Error("You must be signed in to end a stream");
    const row = await ctx.db
      .query("streamRooms")
      .withIndex("by_external_id", (q) => q.eq("externalId", args.externalId))
      .unique();
    if (!row) throw new Error("Stream not found");
    if (row.status === "ended") return streamDocToRoom(row);
    // Only the streamer can end their own stream. startedBy stores the app
    // user id (or name fallback) and compares against the resolved caller.
    const streamerId = row.startedBy ?? '';
    const callerId = caller.userId ?? caller.name;
    if (streamerId && streamerId !== callerId) {
      throw new Error("Only the streamer can end this stream");
    }
    await ctx.db.patch(row._id, {
      status: "ended",
      endedAt: now(),
      updatedAt: now(),
    });
    // Mark all joined viewers as left.
    const viewers = await ctx.db
      .query("streamViewers")
      .withIndex("by_stream_status", (q) =>
        q.eq("streamId", args.externalId).eq("status", "joined"),
      )
      .collect();
    const leftAt = now();
    for (const viewer of viewers) {
      await ctx.db.patch(viewer._id, { status: "left", leftAt });
    }
    return streamDocToRoom(
      await ctx.db
        .query("streamRooms")
        .withIndex("by_external_id", (q) => q.eq("externalId", args.externalId))
        .unique(),
    );
  },
});

export const joinStream = mutation({
  args: {
    externalId: v.string(),
    viewerName: v.optional(v.string()),
    viewerEmail: v.optional(v.string()),
    clientKey: v.optional(v.string()),
    ...callerArgs,
  },
  handler: async (ctx, args) => {
    const caller = await resolveCaller(ctx, args);
    if (!caller) throw new Error("You must be signed in to join a stream");
    await enforceRateLimit(ctx, caller.userId, "join_stream");

    const row = await ctx.db
      .query("streamRooms")
      .withIndex("by_external_id", (q) => q.eq("externalId", args.externalId))
      .unique();
    if (!row) throw new Error("Stream not found");
    if (row.status !== "live") throw new Error("Stream is not live");

    const maxViewers = Number(row.maxViewers ?? MAX_VIEWERS_DEFAULT);
    const viewerUserId = caller.userId ?? caller.email ?? caller.name;
    const viewerName = args.viewerName ?? caller.name;
    const viewerEmail = args.viewerEmail ?? caller.email;

    // Upsert-on-existing-viewer: a reconnecting viewer reuses their row and
    // does not consume an extra capacity slot.
    const existing = await ctx.db
      .query("streamViewers")
      .withIndex("by_stream_viewer", (q) =>
        q.eq("streamId", args.externalId).eq("viewerUserId", viewerUserId),
      )
      .unique();
    if (existing) {
      if (existing.status === "joined") {
        return { ok: true, viewerId: existing._id, alreadyJoined: true };
      }
      await ctx.db.patch(existing._id, {
        status: "joined",
        joinedAt: now(),
        leftAt: undefined,
        viewerName,
        viewerEmail,
        clientKey: args.clientKey ?? existing.clientKey,
      });
      return { ok: true, viewerId: existing._id, alreadyJoined: false };
    }

    // Atomic capacity check: viewer 21 is rejected.
    const joined = await countJoinedViewers(ctx, args.externalId);
    if (joined >= maxViewers) {
      throw new Error(
        `This stream is at capacity (${maxViewers} viewers). Try again later.`,
      );
    }

    await ctx.db.insert("streamViewers", {
      streamId: args.externalId,
      viewerUserId,
      viewerName,
      viewerEmail,
      status: "joined",
      joinedAt: now(),
      clientKey: args.clientKey,
    });
    await ctx.db.patch(row._id, {
      viewerCount: joined + 1,
      updatedAt: now(),
    });
    return {
      ok: true,
      viewerId: (await ctx.db
        .query("streamViewers")
        .withIndex("by_stream_viewer", (q) =>
          q.eq("streamId", args.externalId).eq("viewerUserId", viewerUserId),
        )
        .unique())?._id,
      alreadyJoined: false,
    };
  },
});

export const leaveStream = mutation({
  args: { externalId: v.string(), ...callerArgs },
  handler: async (ctx, args) => {
    const caller = await resolveCaller(ctx, args);
    if (!caller) return;
    const viewerUserId = caller.userId ?? caller.email ?? caller.name;
    const row = await ctx.db
      .query("streamViewers")
      .withIndex("by_stream_viewer", (q) =>
        q.eq("streamId", args.externalId).eq("viewerUserId", viewerUserId),
      )
      .unique();
    if (!row) return;
    const nowTs = now();
    await ctx.db.patch(row._id, {
      status: "left",
      leftAt: nowTs,
    });
    // Recompute viewer count to stay accurate after races/disconnects.
    const joined = await countJoinedViewers(ctx, args.externalId);
    const room = await ctx.db
      .query("streamRooms")
      .withIndex("by_external_id", (q) => q.eq("externalId", args.externalId))
      .unique();
    if (room) {
      await ctx.db.patch(room._id, { viewerCount: joined, updatedAt: nowTs });
    }
  },
});

export const sendStreamSignal = mutation({
  args: {
    externalId: v.string(),
    receiverId: v.optional(v.string()),
    type: v.string(),
    payload: v.optional(v.string()),
    ...callerArgs,
  },
  handler: async (ctx, args) => {
    const caller = await resolveCaller(ctx, args);
    if (!caller) throw new Error("You must be signed in to send a signal");
    const room = await ctx.db
      .query("streamRooms")
      .withIndex("by_external_id", (q) => q.eq("externalId", args.externalId))
      .unique();
    if (!room) throw new Error("Stream not found");
    await ctx.db.insert("streamSignals", {
      streamId: args.externalId,
      senderId: caller.userId ?? caller.name,
      senderName: caller.name,
      receiverId: args.receiverId ?? null,
      type: args.type,
      payload: args.payload ?? null,
      createdAt: now(),
      processedAt: null,
    });
    return { ok: true };
  },
});

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 20;

// ---------------------------------------------------------------------------
// Clip processing & B2 upload helpers
// ---------------------------------------------------------------------------

/** Simulate a background worker that processes a clip.
 * In production this would be a separate scheduled function.
 * Here we just mark the clip through the state machine and return
 * placeholder URLs that the client can replace with real uploads.
 */
async function simulateClipProcessing(
  ctx: WriteCtx,
  clipId: string,
  externalId: string,
): Promise<{ clipId: string; state: string; videoUrl?: string; thumbnailUrl?: string }> {
  // Mark as Processing
  await ctx.db.patch(clipId, { state: "Processing" as const });

  // Simulate FFmpeg segment extraction + B2 upload latency.
  await new Promise((resolve) => setTimeout(resolve, 1_200));

  // Placeholder URLs — the client should replace these with actual uploads.
  const placeholderVideo = `b2://clips/${externalId}/${clipId}.mp4`;
  const placeholderThumb = `b2://thumbs/${externalId}/${clipId}.jpg`;

  // Mark as Published with placeholder URLs.
  await ctx.db.patch(clipId, {
    state: "Published" as const,
    videoUrl: placeholderVideo,
    thumbnailUrl: placeholderThumb,
  });

  return { clipId, state: "Published", videoUrl: placeholderVideo, thumbnailUrl: placeholderThumb };
}

export const processClip = mutation({
  args: { clipId: v.string() },
  handler: async (ctx, args) => {
    // Find the clip by streamId + clipId.
    const clip = await ctx.db
      .query("streamClips")
      .withIndex("by_clip_id", (q) => q.eq("clipId", args.clipId))
      .unique();
    if (!clip) throw new Error("Clip not found");

    return await simulateClipProcessing(ctx, args.clipId, clip.streamId);
  },
});

// ---------------------------------------------------------------------------
// Clip creation (enhanced — now also triggers processing via simulateClipProcessing)
// ---------------------------------------------------------------------------

export const createClip = mutation({
  args: {
    externalId: v.string(),
    clipId: v.string(),
    title: v.string(),
    description: v.optional(v.string()),
    startOffsetSec: v.number(),
    endOffsetSec: v.number(),
    durationSec: v.number(),
    state: v.optional(v.string()),
    ...callerArgs,
  },
  handler: async (ctx, args) => {
    const caller = await resolveCaller(ctx, args);
    if (!caller) throw new Error("You must be signed in to create a clip");
    await enforceRateLimit(ctx, caller.userId, "create_clip");
    const room = await ctx.db
      .query("streamRooms")
      .withIndex("by_external_id", (q) => q.eq("externalId", args.externalId))
      .unique();
    if (!room) throw new Error("Stream not found");

    const nowTs = now();
    const existing = await ctx.db
      .query("streamClips")
      .withIndex("by_stream", (q) => q.eq("streamId", args.externalId))
      .collect();
    const dup = existing.find(
      (row) => row.clipId === args.clipId && row.createdBy === (caller.userId ?? caller.name),
    );
    if (dup) {
      await ctx.db.patch(dup._id, {
        title: args.title,
        description: args.description,
        startOffsetSec: args.startOffsetSec,
        endOffsetSec: args.endOffsetSec,
        durationSec: args.durationSec,
        state: args.state ?? "Queued",
        updatedAt: nowTs,
      });
      // Also trigger simulated processing for the existing clip.
      await simulateClipProcessing(ctx, dup._id, args.externalId);
      return { clipId: dup._id, state: args.state ?? "Queued" };
    }
    await ctx.db.insert("streamClips", {
      streamId: args.externalId,
      clipId: args.clipId,
      title: args.title,
      description: args.description,
      startOffsetSec: args.startOffsetSec,
      endOffsetSec: args.endOffsetSec,
      durationSec: args.durationSec,
      state: args.state ?? "Queued",
      createdBy: caller.userId ?? caller.name,
      createdByName: caller.name,
      createdAt: nowTs,
      updatedAt: nowTs,
    });
    // Immediately trigger simulated processing so the clip moves to Published
    // with placeholder URLs right away (useful for demo / rapid iteration).
    await simulateClipProcessing(ctx, args.clipId, args.externalId);
    return { clipId: args.clipId, state: args.state ?? "Queued" };
  },
});

// Re-exported to avoid unused type warnings when imports change.
export type StreamIds = {
  room: import("../../_shared/stub.ts").Id<"streamRooms">;
  viewer: import("../../_shared/stub.ts").Id<"streamViewers">;
  clip: import("../../_shared/stub.ts").Id<"streamClips">;
};
