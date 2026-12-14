import { mutation, query } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { v } from "convex/values";

// Call sessions shared by the inbox (1:1 + clan calls) and party rooms.
// A call row is created the moment the user taps voice/video, so the callee
// list, media flags, in-call chat and end time all persist in Convex.

const participantInput = v.object({
  name: v.string(),
  avatar: v.optional(v.string()),
  initials: v.optional(v.string()),
});

function formatClock(ts: number) {
  const date = new Date(ts);
  const hours = date.getUTCHours();
  const minutes = date.getUTCMinutes();
  const suffix = hours >= 12 ? "PM" : "AM";
  const displayHour = hours % 12 || 12;
  return `${displayHour}:${String(minutes).padStart(2, "0")} ${suffix}`;
}

function formatDuration(ms: number) {
  const totalSeconds = Math.max(Math.round(ms / 1000), 0);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const hours = Math.floor(minutes / 60);
  if (hours > 0) return `${hours}h ${minutes % 60}m`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
}

function toRoomName(clientKey: string) {
  const safeKey = clientKey.toLowerCase().replace(/[^a-z0-9-]/g, "-");
  return `wryxhub-${safeKey}`.slice(0, 64);
}

type ReadCtx = { db: QueryCtx["db"] };
type WriteCtx = { db: MutationCtx["db"] };

async function findCallByKey(ctx: ReadCtx, clientKey: string) {
  return await ctx.db
    .query("callRooms")
    .withIndex("by_client_key", (q) => q.eq("clientKey", clientKey))
    .unique();
}

async function findThread(ctx: ReadCtx, externalId: string) {
  return await ctx.db
    .query("inboxThreads")
    .withIndex("by_external_id", (q) => q.eq("externalId", externalId))
    .unique();
}

async function appendThreadCallMessage(
  ctx: WriteCtx,
  threadId: Id<"inboxThreads">,
  authorName: string,
  text: string,
  callKind: "voice" | "video",
  callStatus: "started" | "ended" | "missed",
  timestamp?: string,
) {
  const now = Date.now();
  await ctx.db.insert("inboxMessages", {
    threadId,
    authorName,
    text,
    kind: "call",
    callKind,
    callStatus,
    timestamp: timestamp ?? formatClock(now),
    createdAt: now,
  });
  await ctx.db.patch(threadId, {
    summary: text,
    lastMessageAt: now,
    updatedAt: now,
  });
}

// ============ Queries =================

export const listActive = query({
  args: {},
  handler: async (ctx) => {
    const rooms = await ctx.db
      .query("callRooms")
      .withIndex("by_status", (q) => q.eq("status", "live"))
      .collect();
    return rooms;
  },
});

export const getByClientKey = query({
  args: { clientKey: v.string() },
  handler: async (ctx, args) => {
    const call = await findCallByKey(ctx, args.clientKey);
    if (!call) return null;

    const [participants, messages] = await Promise.all([
      ctx.db
        .query("callParticipants")
        .withIndex("by_call", (q) => q.eq("callRoomId", call._id))
        .collect(),
      ctx.db
        .query("callMessages")
        .withIndex("by_call_created", (q) => q.eq("callRoomId", call._id))
        .order("asc")
        .collect(),
    ]);

    return { ...call, participants, messages };
  },
});

export const listMessages = query({
  args: { clientKey: v.string() },
  handler: async (ctx, args) => {
    const call = await findCallByKey(ctx, args.clientKey);
    if (!call) return [];
    return await ctx.db
      .query("callMessages")
      .withIndex("by_call_created", (q) => q.eq("callRoomId", call._id))
      .order("asc")
      .collect();
  },
});

// ============ Mutations =================

export const start = mutation({
  args: {
    clientKey: v.string(),
    kind: v.union(v.literal("voice"), v.literal("video")),
    scope: v.union(
      v.literal("direct"),
      v.literal("clan"),
      v.literal("party"),
    ),
    title: v.string(),
    threadExternalId: v.optional(v.string()),
    startedBy: v.string(),
    participants: v.array(participantInput),
    // Client clock label so the thread transcript matches the user's timezone.
    timestamp: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const existing = await findCallByKey(ctx, args.clientKey);
    if (existing) return existing._id;

    const now = Date.now();
    const isVideo = args.kind === "video";

    const callId = await ctx.db.insert("callRooms", {
      clientKey: args.clientKey,
      kind: args.kind,
      scope: args.scope,
      title: args.title,
      threadExternalId: args.threadExternalId,
      livekitRoomName: toRoomName(args.clientKey),
      status: "live",
      startedBy: args.startedBy,
      startedAt: now,
    });

    // The caller is already in the room; everyone else is invited.
    await ctx.db.insert("callParticipants", {
      callRoomId: callId,
      name: args.startedBy,
      role: "host",
      status: "joined",
      isMuted: false,
      isCameraOn: isVideo,
      isScreenSharing: false,
      joinedAt: now,
    });

    for (const person of args.participants) {
      if (person.name === args.startedBy) continue;
      const alreadyInvited = await ctx.db
        .query("callParticipants")
        .withIndex("by_call_name", (q) =>
          q.eq("callRoomId", callId).eq("name", person.name),
        )
        .unique();
      if (alreadyInvited) continue;
      await ctx.db.insert("callParticipants", {
        callRoomId: callId,
        name: person.name,
        avatar: person.avatar,
        initials: person.initials,
        role: "guest",
        status: "invited",
        isMuted: false,
        isCameraOn: isVideo,
        isScreenSharing: false,
      });
    }

    if (args.threadExternalId) {
      const thread = await findThread(ctx, args.threadExternalId);
      if (thread) {
        await appendThreadCallMessage(
          ctx,
          thread._id,
          args.startedBy,
          `Started a ${args.kind} call`,
          args.kind,
          "started",
          args.timestamp,
        );
      }
    }

    return callId;
  },
});

export const join = mutation({
  args: { clientKey: v.string(), name: v.string() },
  handler: async (ctx, args) => {
    const call = await findCallByKey(ctx, args.clientKey);
    if (!call || call.status === "ended") return null;

    const now = Date.now();
    const participant = await ctx.db
      .query("callParticipants")
      .withIndex("by_call_name", (q) =>
        q.eq("callRoomId", call._id).eq("name", args.name),
      )
      .unique();

    if (participant) {
      await ctx.db.patch(participant._id, {
        status: "joined",
        joinedAt: now,
        leftAt: undefined,
      });
    } else {
      await ctx.db.insert("callParticipants", {
        callRoomId: call._id,
        name: args.name,
        role: "guest",
        status: "joined",
        isMuted: false,
        isCameraOn: call.kind === "video",
        isScreenSharing: false,
        joinedAt: now,
      });
    }

    if (call.status !== "live") {
      await ctx.db.patch(call._id, { status: "live" });
    }

    return call._id;
  },
});

export const leave = mutation({
  args: { clientKey: v.string(), name: v.string() },
  handler: async (ctx, args) => {
    const call = await findCallByKey(ctx, args.clientKey);
    if (!call) return;

    const participant = await ctx.db
      .query("callParticipants")
      .withIndex("by_call_name", (q) =>
        q.eq("callRoomId", call._id).eq("name", args.name),
      )
      .unique();
    if (!participant) return;

    await ctx.db.patch(participant._id, {
      status: "left",
      leftAt: Date.now(),
    });
  },
});

export const setMedia = mutation({
  args: {
    clientKey: v.string(),
    name: v.string(),
    isMuted: v.optional(v.boolean()),
    isCameraOn: v.optional(v.boolean()),
    isScreenSharing: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const call = await findCallByKey(ctx, args.clientKey);
    if (!call) return;

    const participant = await ctx.db
      .query("callParticipants")
      .withIndex("by_call_name", (q) =>
        q.eq("callRoomId", call._id).eq("name", args.name),
      )
      .unique();
    if (!participant) return;

    await ctx.db.patch(participant._id, {
      ...(args.isMuted === undefined ? {} : { isMuted: args.isMuted }),
      ...(args.isCameraOn === undefined
        ? {}
        : { isCameraOn: args.isCameraOn }),
      ...(args.isScreenSharing === undefined
        ? {}
        : { isScreenSharing: args.isScreenSharing }),
    });
  },
});

export const end = mutation({
  args: { clientKey: v.string(), timestamp: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const call = await findCallByKey(ctx, args.clientKey);
    if (!call || call.status === "ended") return null;

    const now = Date.now();
    await ctx.db.patch(call._id, { status: "ended", endedAt: now });

    const participants = await ctx.db
      .query("callParticipants")
      .withIndex("by_call", (q) => q.eq("callRoomId", call._id))
      .collect();
    for (const participant of participants) {
      if (participant.status === "joined") {
        await ctx.db.patch(participant._id, {
          status: "left",
          leftAt: now,
        });
      }
    }

    if (call.threadExternalId) {
      const thread = await findThread(ctx, call.threadExternalId);
      if (thread) {
        await appendThreadCallMessage(
          ctx,
          thread._id,
          call.startedBy,
          `${call.kind === "video" ? "Video" : "Voice"} call ended · ${formatDuration(
            now - call.startedAt,
          )}`,
          call.kind,
          "ended",
          args.timestamp,
        );
      }
    }

    return call._id;
  },
});

export const sendMessage = mutation({
  args: {
    clientKey: v.string(),
    authorName: v.string(),
    authorAvatar: v.optional(v.string()),
    text: v.string(),
  },
  handler: async (ctx, args) => {
    const call = await findCallByKey(ctx, args.clientKey);
    if (!call) throw new Error("Call not found");

    const text = args.text.trim();
    if (!text) throw new Error("Message cannot be empty");

    return await ctx.db.insert("callMessages", {
      callRoomId: call._id,
      authorName: args.authorName,
      authorAvatar: args.authorAvatar,
      text,
      createdAt: Date.now(),
    });
  },
});
