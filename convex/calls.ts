import { mutation, query } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { v } from "convex/values";
import {
  assertCallParticipant,
  assertHost,
  assertInviteesAllowed,
  assertThreadMember,
  assertZoneAccess,
  ensureUserExists,
  notifyByEmailOrName,
  resolveCaller,
  sameName,
  type SecureCtx,
} from "./lib/callSecurity";
import { areUsersFriends } from "./lib/userHelpers";

// Call sessions shared by the inbox (1:1 + clan calls), zone voice channels and
// party rooms. Convex holds metadata/invitations/presence and relays native
// WebRTC SDP/ICE signals; media flows peer-to-peer in the browser.

const MIN_MESH_PARTICIPANTS = 2;
const DEFAULT_MAX_PARTICIPANTS = 6;
const HARD_MAX_PARTICIPANTS = 8;

const participantInput = v.object({
  name: v.string(),
  email: v.optional(v.string()),
  avatar: v.optional(v.string()),
  initials: v.optional(v.string()),
});

const callerArgs = {
  name: v.optional(v.string()),
  email: v.optional(v.string()),
};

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

function clampParticipantLimit(limit?: number) {
  const value = Math.floor(limit ?? DEFAULT_MAX_PARTICIPANTS);
  if (!Number.isFinite(value)) return DEFAULT_MAX_PARTICIPANTS;
  return Math.min(Math.max(value, MIN_MESH_PARTICIPANTS), HARD_MAX_PARTICIPANTS);
}

async function deleteSignalsForCall(ctx: WriteCtx, callId: Id<"callRooms">) {
  const signals = await ctx.db
    .query("callSignals")
    .withIndex("by_call_created", (q) => q.eq("callId", callId))
    .collect();
  for (const signal of signals) {
    await ctx.db.delete(signal._id);
  }
}

async function deleteSignalsForParticipant(
  ctx: WriteCtx,
  callId: Id<"callRooms">,
  participantId: string,
) {
  const signals = await ctx.db
    .query("callSignals")
    .withIndex("by_call_created", (q) => q.eq("callId", callId))
    .collect();
  for (const signal of signals) {
    if (signal.senderId === participantId || signal.receiverId === participantId) {
      await ctx.db.delete(signal._id);
    }
  }
}

async function findThread(ctx: ReadCtx, externalId: string) {
  return await ctx.db
    .query("inboxThreads")
    .withIndex("by_external_id", (q) => q.eq("externalId", externalId))
    .unique();
}

async function findParticipant(
  ctx: SecureCtx,
  callId: Id<"callRooms">,
  identity: { name?: string; email?: string },
) {
  const participants = await ctx.db
    .query("callParticipants")
    .withIndex("by_call", (q) => q.eq("callRoomId", callId))
    .collect();
  const email = identity.email?.trim().toLocaleLowerCase();
  const localPart = email?.split("@")[0];
  return (
    participants.find(
      (participant) =>
        (email && participant.email?.toLocaleLowerCase() === email) ||
        sameName(participant.name, identity.name) ||
        sameName(participant.name, localPart),
    ) ?? null
  );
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
  args: callerArgs,
  handler: async (ctx, args) => {
    const caller = await resolveCaller(ctx, args);
    if (!caller) return [];
    const rooms = await ctx.db
      .query("callRooms")
      .withIndex("by_status", (q) => q.eq("status", "live"))
      .collect();
    const visible = [];
    for (const room of rooms) {
      const participant = await findParticipant(ctx, room._id, caller);
      if (participant) visible.push(room);
    }
    return visible;
  },
});

/** Calls ringing for the current user; drives the incoming-call popup. */
export const incomingFor = query({
  args: callerArgs,
  handler: async (ctx, args) => {
    const caller = await resolveCaller(ctx, args);
    if (!caller) return [];
    const ringing = await ctx.db
      .query("callRooms")
      .withIndex("by_status", (q) => q.eq("status", "ringing"))
      .collect();
    const now = Date.now();
    const incoming = [];
    for (const call of ringing) {
      if (now - call.startedAt > 120_000) continue;
      const participant = await findParticipant(ctx, call._id, caller);
      if (participant?.status === "invited") {
        incoming.push({
          ...call,
          invitationId: participant._id,
          invitationStatus: participant.status,
        });
      }
    }
    return incoming;
  },
});

/** Server-side room permission summary; never exposes call metadata to outsiders. */
export const permissionFor = query({
  args: { clientKey: v.string(), ...callerArgs },
  handler: async (ctx, args) => {
    const call = await findCallByKey(ctx, args.clientKey);
    if (!call || call.status === "ended") {
      return {
        allowed: false,
        role: "guest",
        status: "ended",
        callStatus: "ended" as const,
        participantStatus: "left" as const,
        webrtcRoomName: null,
        kind: "video" as const,
        title: "",
        callId: null,
      };
    }
    const caller = await resolveCaller(ctx, args);
    if (!caller) {
      return {
        allowed: false,
        role: "guest",
        status: "unknown",
        callStatus: call.status,
        participantStatus: "left" as const,
        webrtcRoomName: call.webrtcRoomName,
        kind: call.kind,
        title: call.title,
        callId: null,
      };
    }
    try {
      const { participant } = await assertCallParticipant(ctx, call._id, caller);
      const canJoin =
        participant.status === "invited" || participant.status === "joined";
      return {
        allowed: canJoin,
        role: participant.role,
        status: participant.status,
        callStatus: call.status,
        participantStatus: participant.status,
        webrtcRoomName: call.webrtcRoomName,
        kind: call.kind,
        title: call.title,
        callId: canJoin ? call._id : null,
      };
    } catch {
      return {
        allowed: false,
        role: "guest",
        status: "unknown",
        callStatus: call.status,
        participantStatus: "left" as const,
        webrtcRoomName: call.webrtcRoomName,
        kind: call.kind,
        title: call.title,
        callId: null,
      };
    }
  },
});

export const getByClientKey = query({
  args: { clientKey: v.string(), ...callerArgs },
  handler: async (ctx, args) => {
    const call = await findCallByKey(ctx, args.clientKey);
    if (!call) return null;
    const caller = await resolveCaller(ctx, args);
    if (!caller) return null;
    try {
      await assertCallParticipant(ctx, call._id, caller);
    } catch {
      return null;
    }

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
  args: { clientKey: v.string(), ...callerArgs },
  handler: async (ctx, args) => {
    const call = await findCallByKey(ctx, args.clientKey);
    if (!call) return [];
    const caller = await resolveCaller(ctx, args);
    if (!caller) return [];
    try {
      await assertCallParticipant(ctx, call._id, caller);
    } catch {
      return [];
    }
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
      v.literal("voice-channel"),
    ),
    title: v.string(),
    threadExternalId: v.optional(v.string()),
    zoneExternalId: v.optional(v.string()),
    startedBy: v.string(),
    participants: v.array(participantInput),
    maxParticipants: v.optional(v.number()),
    timestamp: v.optional(v.string()),
    ...callerArgs,
  },
  handler: async (ctx, args) => {
    const caller = await resolveCaller(ctx, {
      name: args.name ?? args.startedBy,
      email: args.email,
    });
    if (!caller) throw new Error("You must be signed in to start a call");

    const existing = await findCallByKey(ctx, args.clientKey);
    if (existing) {
      if (existing.status === "ended") {
        throw new Error("This call has already ended");
      }
      // Only someone already part of the room may reopen it.
      await assertCallParticipant(ctx, existing._id, caller);
      return existing._id;
    }

    // Strict friend-request-first gate for direct 1:1 voice/video calls.
    // Use ensureUserExists to create user records for fresh local accounts
    // so they can receive calls and notifications even before explicit registration.
    if (args.scope === "direct" && args.participants.length > 0) {
      const callerUser = caller.userId
        ? await ctx.db.get(caller.userId)
        : await ensureUserExists(ctx, caller.email, caller.name);
      if (!callerUser) {
        throw new Error("Accept friend request first to message or call");
      }
      for (const person of args.participants) {
        if (sameName(person.name, caller.name)) continue;
        const invitedUser = await ensureUserExists(ctx, person.email, person.name);
        if (!invitedUser || !(await areUsersFriends(ctx, callerUser._id, invitedUser._id))) {
          throw new Error("Accept friend request first to message or call");
        }
      }
    }

    if (args.zoneExternalId) {
      await assertZoneAccess(ctx, args.zoneExternalId, caller);
    }

    if (args.threadExternalId) {
      await assertThreadMember(ctx, args.threadExternalId, caller);
      await assertInviteesAllowed(ctx, args.threadExternalId, args.participants);
    }

    const now = Date.now();
    const isVideo = args.kind === "video";
    const hostInput = args.participants.find((person) =>
      sameName(person.name, caller.name),
    );
    const inviteOnly = args.scope !== "voice-channel";
    const status = inviteOnly && args.participants.length > 0 ? "ringing" : "live";

    const callId = await ctx.db.insert("callRooms", {
      clientKey: args.clientKey,
      kind: args.kind,
      scope: args.scope,
      title: args.title,
      threadExternalId: args.threadExternalId,
      zoneExternalId: args.zoneExternalId,
      webrtcRoomName: toRoomName(args.clientKey),
      maxParticipants: clampParticipantLimit(args.maxParticipants),
      status,
      startedBy: caller.name,
      startedByEmail: caller.email,
      startedAt: now,
      lastActivityAt: now,
    });

    await ctx.db.insert("callParticipants", {
      callRoomId: callId,
      name: caller.name,
      email: caller.email,
      avatar: hostInput?.avatar,
      initials: hostInput?.initials,
      role: "host",
      status: "joined",
      isMuted: false,
      isCameraOn: isVideo,
      isScreenSharing: false,
      joinedAt: now,
      lastSeenAt: now,
    });

    for (const person of args.participants) {
      if (sameName(person.name, caller.name)) continue;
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
        email: person.email,
        avatar: person.avatar,
        initials: person.initials,
        role: "guest",
        status: "invited",
        isMuted: false,
        isCameraOn: isVideo,
        isScreenSharing: false,
        lastSeenAt: now,
      });
      await notifyByEmailOrName(
        ctx,
        person,
        `${caller.name} is calling you`,
        args.title,
        { clientKey: args.clientKey, callKind: args.kind },
        "call_incoming",
      );
    }

    if (args.threadExternalId) {
      const thread = await findThread(ctx, args.threadExternalId);
      if (thread) {
        await appendThreadCallMessage(
          ctx,
          thread._id,
          caller.name,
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
  args: { clientKey: v.string(), ...callerArgs },
  handler: async (ctx, args) => {
    const call = await findCallByKey(ctx, args.clientKey);
    if (!call || call.status === "ended") return null;
    const caller = await resolveCaller(ctx, args);
    if (!caller) throw new Error("You must be signed in to join a call");

    const now = Date.now();
    let participant = await findParticipant(ctx, call._id, caller);
    if (!participant) {
      // Zone voice channels and party rooms are joinable by signed-in members
      // who know the room key; private direct/clan calls require an invite row.
      if (call.scope !== "voice-channel" && call.scope !== "party") {
        throw new Error("You are not invited to this call");
      }
      if (call.zoneExternalId) {
        // Voice channels can point at a zone that only exists in the local
        // catalog; enforce the allowlist when the row is present, otherwise the
        // resolved caller above is already the access check.
        const zoneRow = await ctx.db
          .query("zones")
          .withIndex("by_external_id", (q) =>
            q.eq("externalId", call.zoneExternalId!),
          )
          .unique();
        if (zoneRow) {
          await assertZoneAccess(ctx, call.zoneExternalId, caller);
        }
      }
      const all = await ctx.db
        .query("callParticipants")
        .withIndex("by_call", (q) => q.eq("callRoomId", call._id))
        .collect();
      const activeCount = all.filter(
        (person) => person.status === "joined" || person.status === "invited",
      ).length;
      const limit = clampParticipantLimit(call.maxParticipants);
      if (activeCount >= limit) {
        throw new Error(
          `This call is full (P2P mesh supports up to ${limit} participants)`,
        );
      }
      const participantId = await ctx.db.insert("callParticipants", {
        callRoomId: call._id,
        name: caller.name,
        email: caller.email,
        role: "guest",
        status: "joined",
        isMuted: false,
        isCameraOn: call.kind === "video",
        isScreenSharing: false,
        joinedAt: now,
        lastSeenAt: now,
      });
      participant = await ctx.db.get(participantId);
    } else {
      if (participant.status === "declined") {
        throw new Error("This call was declined");
      }
      if (participant.status !== "joined") {
        const all = await ctx.db
          .query("callParticipants")
          .withIndex("by_call", (q) => q.eq("callRoomId", call._id))
          .collect();
        const activeCount = all.filter((person) => person.status === "joined").length;
        const limit = clampParticipantLimit(call.maxParticipants);
        if (activeCount >= limit) {
          throw new Error(
            `This call is full (P2P mesh supports up to ${limit} participants)`,
          );
        }
      }
      await ctx.db.patch(participant._id, {
        status: "joined",
        joinedAt: now,
        leftAt: undefined,
        lastSeenAt: now,
      });
    }

    // A ringing call stays "ringing" while only the host is in the room; the
    // caller's own join must not hide the invitation from the recipient.
    // It becomes "live" once at least two participants have joined (or for
    // open rooms that start live).
    const allParticipants = await ctx.db
      .query("callParticipants")
      .withIndex("by_call", (q) => q.eq("callRoomId", call._id))
      .collect();
    const joinedCount = allParticipants.filter(
      (person) => person.status === "joined",
    ).length;
    const shouldGoLive =
      call.status === "live" ||
      joinedCount >= 2 ||
      call.scope === "party" ||
      call.scope === "voice-channel";
    if (call.status !== "live" && shouldGoLive) {
      await ctx.db.patch(call._id, { status: "live", lastActivityAt: now });
    } else {
      await ctx.db.patch(call._id, { lastActivityAt: now });
    }
    return call._id;
  },
});

export const accept = mutation({
  args: { clientKey: v.string(), ...callerArgs },
  handler: async (ctx, args) => {
    const call = await findCallByKey(ctx, args.clientKey);
    if (!call || call.status === "ended") return null;
    const caller = await resolveCaller(ctx, args);
    if (!caller) throw new Error("You must be signed in to answer a call");
    const { participant } = await assertCallParticipant(ctx, call._id, caller);
    if (participant.status === "declined") {
      throw new Error("This call was declined");
    }
    const now = Date.now();
    await ctx.db.patch(participant._id, {
      status: "joined",
      joinedAt: now,
      leftAt: undefined,
      lastSeenAt: now,
    });
    await ctx.db.patch(call._id, { status: "live", lastActivityAt: now });
    return call._id;
  },
});

export const decline = mutation({
  args: {
    clientKey: v.string(),
    timestamp: v.optional(v.string()),
    ...callerArgs,
  },
  handler: async (ctx, args) => {
    const call = await findCallByKey(ctx, args.clientKey);
    if (!call || call.status === "ended") return null;
    const caller = await resolveCaller(ctx, args);
    if (!caller) throw new Error("You must be signed in to decline a call");
    const { participant } = await assertCallParticipant(ctx, call._id, caller);
    const now = Date.now();
    await ctx.db.patch(participant._id, {
      status: "declined",
      missedAt: now,
      lastSeenAt: now,
    });
    await ctx.db.patch(call._id, { lastActivityAt: now });

    if (call.threadExternalId && !participant.missedAt) {
      const thread = await findThread(ctx, call.threadExternalId);
      if (thread) {
        await appendThreadCallMessage(
          ctx,
          thread._id,
          caller.name,
          `Missed ${call.kind} call`,
          call.kind,
          "missed",
          args.timestamp,
        );
      }
    }
    return call._id;
  },
});

export const leave = mutation({
  args: { clientKey: v.string(), ...callerArgs },
  handler: async (ctx, args) => {
    const call = await findCallByKey(ctx, args.clientKey);
    if (!call) return;
    const caller = await resolveCaller(ctx, args);
    if (!caller) return;
    try {
      const { participant } = await assertCallParticipant(ctx, call._id, caller);
      const now = Date.now();
      await ctx.db.patch(participant._id, {
        status: "left",
        leftAt: now,
        isScreenSharing: false,
        lastSeenAt: now,
      });
      await deleteSignalsForParticipant(ctx, call._id, String(participant._id));
      const remaining = await ctx.db
        .query("callParticipants")
        .withIndex("by_call", (q) => q.eq("callRoomId", call._id))
        .collect();
      const stillJoined = remaining.filter(
        (person) => person.status === "joined" && String(person._id) !== String(participant._id),
      );
      if (stillJoined.length === 0 && call.scope !== "voice-channel") {
        await ctx.db.patch(call._id, {
          status: "ended",
          endedAt: now,
          endedBy: caller.name,
          lastActivityAt: now,
        });
        await deleteSignalsForCall(ctx, call._id);
      } else {
        await ctx.db.patch(call._id, { lastActivityAt: now });
      }
    } catch {
      // Leaving an already-ended call is a no-op.
    }
  },
});

/** Reconnect-safe presence heartbeat for an open call room. */
export const heartbeat = mutation({
  args: { clientKey: v.string(), ...callerArgs },
  handler: async (ctx, args) => {
    const call = await findCallByKey(ctx, args.clientKey);
    if (!call || call.status === "ended") return;
    const caller = await resolveCaller(ctx, args);
    if (!caller) return;
    try {
      const { participant } = await assertCallParticipant(ctx, call._id, caller);
      await ctx.db.patch(participant._id, { lastSeenAt: Date.now() });
      await ctx.db.patch(call._id, { lastActivityAt: Date.now() });
    } catch {
      // Ignore heartbeats from stale sessions.
    }
  },
});

export const setMedia = mutation({
  args: {
    clientKey: v.string(),
    isMuted: v.optional(v.boolean()),
    isCameraOn: v.optional(v.boolean()),
    isScreenSharing: v.optional(v.boolean()),
    ...callerArgs,
  },
  handler: async (ctx, args) => {
    const call = await findCallByKey(ctx, args.clientKey);
    if (!call || call.status === "ended") return;
    const caller = await resolveCaller(ctx, args);
    if (!caller) return;
    try {
      const { participant } = await assertCallParticipant(ctx, call._id, caller);
      await ctx.db.patch(participant._id, {
        ...(args.isMuted === undefined ? {} : { isMuted: args.isMuted }),
        ...(args.isCameraOn === undefined ? {} : { isCameraOn: args.isCameraOn }),
        ...(args.isScreenSharing === undefined ? {} : { isScreenSharing: args.isScreenSharing }),
        lastSeenAt: Date.now(),
      });
      await ctx.db.patch(call._id, { lastActivityAt: Date.now() });
    } catch {
      // Media changes from a removed participant are ignored.
    }
  },
});

export const end = mutation({
  args: {
    clientKey: v.string(),
    timestamp: v.optional(v.string()),
    endForAll: v.optional(v.boolean()),
    ...callerArgs,
  },
  handler: async (ctx, args) => {
    const call = await findCallByKey(ctx, args.clientKey);
    if (!call || call.status === "ended") return null;
    const caller = await resolveCaller(ctx, args);
    if (!caller) throw new Error("You must be signed in to leave a call");
    const { participant, participants } = await assertCallParticipant(
      ctx,
      call._id,
      caller,
    );
    const now = Date.now();

    // `endForAll` defaults to true for older callers. The UI's Leave button
    // passes false so a guest leaving never ends the host's call.
    if (args.endForAll !== false) {
      assertHost(caller, call.startedBy, participant.role);
      await ctx.db.patch(call._id, {
        status: "ended",
        endedAt: now,
        endedBy: caller.name,
        lastActivityAt: now,
      });
      for (const member of participants) {
        if (member.status === "joined") {
          await ctx.db.patch(member._id, { status: "left", leftAt: now });
        }
        await deleteSignalsForParticipant(ctx, call._id, String(member._id));
        if (
          member.status === "invited" &&
          call.scope !== "voice-channel" &&
          call.scope !== "party" &&
          !member.missedAt
        ) {
          await ctx.db.patch(member._id, { missedAt: now });
          if (call.threadExternalId) {
            const thread = await findThread(ctx, call.threadExternalId);
            if (thread) {
              await appendThreadCallMessage(
                ctx,
                thread._id,
                call.startedBy,
                `Missed ${call.kind} call`,
                call.kind,
                "missed",
                args.timestamp,
              );
            }
          }
          await notifyByEmailOrName(
            ctx,
            member,
            `Missed ${call.kind} call`,
            call.title,
            { clientKey: call.clientKey },
            "call_missed",
          );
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
      // Clean up signaling messages for the ended call
      await deleteSignalsForCall(ctx, call._id);
      return call._id;
    }

    await ctx.db.patch(participant._id, {
      status: "left",
      leftAt: now,
      isScreenSharing: false,
      lastSeenAt: now,
    });
    await deleteSignalsForParticipant(ctx, call._id, String(participant._id));
    const remaining = await ctx.db
      .query("callParticipants")
      .withIndex("by_call", (q) => q.eq("callRoomId", call._id))
      .collect();
    const stillJoined = remaining.filter(
      (person) => person.status === "joined" && String(person._id) !== String(participant._id),
    );
    if (stillJoined.length === 0 && call.scope !== "voice-channel") {
      // Nobody is left in the room: end the call so invited guests do not keep
      // ringing and the room does not stay live forever.
      await ctx.db.patch(call._id, {
        status: "ended",
        endedAt: now,
        endedBy: caller.name,
        lastActivityAt: now,
      });
      for (const member of remaining) {
        if (member.status === "invited" && !member.missedAt) {
          await ctx.db.patch(member._id, { missedAt: now });
        }
      }
      await deleteSignalsForCall(ctx, call._id);
    } else {
      await ctx.db.patch(call._id, { lastActivityAt: now });
    }
    return call._id;
  },
});

/** Invite additional friends to an existing party/clan call. */
export const invite = mutation({
  args: {
    clientKey: v.string(),
    participants: v.array(participantInput),
    ...callerArgs,
  },
  handler: async (ctx, args) => {
    const call = await findCallByKey(ctx, args.clientKey);
    if (!call || call.status === "ended") throw new Error("Call not found");
    const caller = await resolveCaller(ctx, args);
    if (!caller) throw new Error("You must be signed in to invite people");
    const { participants: existing } = await assertCallParticipant(
      ctx,
      call._id,
      caller,
    );
    const limit = clampParticipantLimit(call.maxParticipants);
    if (existing.length >= limit) {
      throw new Error(
        `This call is full (P2P mesh supports up to ${limit} participants)`,
      );
    }
    const now = Date.now();
    let invited = 0;
    for (const person of args.participants) {
      if (sameName(person.name, caller.name)) continue;
      if (existing.length + invited >= limit) {
        throw new Error(
          `This call is full (P2P mesh supports up to ${limit} participants)`,
        );
      }
      const duplicate = existing.some(
        (row) =>
          (person.email &&
            row.email &&
            row.email.toLocaleLowerCase() === person.email.toLocaleLowerCase()) ||
          sameName(row.name, person.name),
      );
      if (duplicate) continue;
      await ctx.db.insert("callParticipants", {
        callRoomId: call._id,
        name: person.name,
        email: person.email,
        avatar: person.avatar,
        initials: person.initials,
        role: "guest",
        status: "invited",
        isMuted: false,
        isCameraOn: call.kind === "video",
        isScreenSharing: false,
        lastSeenAt: now,
      });
      invited += 1;
      await notifyByEmailOrName(
        ctx,
        person,
        `${caller.name} invited you to a party`,
        call.title,
        { clientKey: call.clientKey, callKind: call.kind },
        "call_incoming",
      );
    }
    await ctx.db.patch(call._id, { lastActivityAt: now });
    return { invited };
  },
});

/** Party host removes a participant from the room. */
export const kickParticipant = mutation({
  args: { clientKey: v.string(), participantId: v.string(), ...callerArgs },
  handler: async (ctx, args) => {
    const call = await findCallByKey(ctx, args.clientKey);
    if (!call || call.status === "ended") throw new Error("Call not found");
    const caller = await resolveCaller(ctx, args);
    if (!caller) throw new Error("You must be signed in to manage a party");
    const { participant: actor, participants } = await assertCallParticipant(
      ctx,
      call._id,
      caller,
    );
    assertHost(caller, call.startedBy, actor.role);
    const target = participants.find(
      (person) => String(person._id) === args.participantId,
    );
    if (!target) throw new Error("Participant not found");
    if (target.role === "host") throw new Error("The host cannot be removed");
    const now = Date.now();
    await ctx.db.patch(target._id, {
      status: "left",
      leftAt: now,
      isScreenSharing: false,
      lastSeenAt: now,
    });
    await deleteSignalsForParticipant(ctx, call._id, String(target._id));
    await ctx.db.patch(call._id, { lastActivityAt: now });
    return { removed: target.name };
  },
});

/** Party host hands leadership to another joined participant. */
export const transferHost = mutation({
  args: { clientKey: v.string(), participantId: v.string(), ...callerArgs },
  handler: async (ctx, args) => {
    const call = await findCallByKey(ctx, args.clientKey);
    if (!call || call.status === "ended") throw new Error("Call not found");
    const caller = await resolveCaller(ctx, args);
    if (!caller) throw new Error("You must be signed in to manage a party");
    const { participant: actor, participants } = await assertCallParticipant(
      ctx,
      call._id,
      caller,
    );
    assertHost(caller, call.startedBy, actor.role);
    const target = participants.find(
      (person) => String(person._id) === args.participantId,
    );
    if (!target) throw new Error("Participant not found");
    if (target.status !== "joined") {
      throw new Error("Only a joined participant can become host");
    }
    if (String(target._id) === String(actor._id)) return { host: target.name };
    await ctx.db.patch(actor._id, { role: "guest" });
    await ctx.db.patch(target._id, { role: "host" });
    await ctx.db.patch(call._id, {
      startedBy: target.name,
      startedByEmail: target.email,
      lastActivityAt: Date.now(),
    });
    return { host: target.name };
  },
});

export const sendMessage = mutation({
  args: {
    clientKey: v.string(),
    authorName: v.string(),
    authorAvatar: v.optional(v.string()),
    text: v.string(),
    ...callerArgs,
  },
  handler: async (ctx, args) => {
    const call = await findCallByKey(ctx, args.clientKey);
    if (!call || call.status === "ended") throw new Error("Call not found");
    const caller = await resolveCaller(ctx, args);
    if (!caller) throw new Error("You must be signed in to chat in a call");
    try {
      await assertCallParticipant(ctx, call._id, caller);
    } catch {
      throw new Error("You are not a participant in this call");
    }
    const text = args.text.trim().slice(0, 2000);
    if (!text) throw new Error("Message cannot be empty");

    return await ctx.db.insert("callMessages", {
      callRoomId: call._id,
      authorName: caller.name,
      authorAvatar: args.authorAvatar,
      text,
      createdAt: Date.now(),
    });
  },
});
