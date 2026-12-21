import { mutation, query } from "../../_shared/stub.ts";
import type { MutationCtx } from "../../_shared/stub.ts";
import type { Id } from "../../_shared/stub.ts";
import { v } from "../../_shared/stub.ts";
import {
  assertZoneAccess,
  resolveCaller,
  sameName,
  type Caller,
} from "./lib/callSecurity.ts";

/**
 * Persistent zone voice channels. Zones are the server/channel context; the
 * actual audio flows over native browser WebRTC, signaled through `callRooms`
 * / `callSignals`. Presence rows keep heartbeat timestamps so stale entries
 * are pruned server-side.
 */

const callerArgs = {
  name: v.optional(v.string()),
  email: v.optional(v.string()),
};

const PRESENCE_TTL_MS = 60 * 1000;
const MAX_MESH_PARTICIPANTS = 6;

type WriteCtx = { db: MutationCtx["db"] };

/** Zone metadata needed to open a voice call; the catalog row may be local-only. */
type VoiceZone = { externalId: string; name: string };

function toRoomName(clientKey: string) {
  const safeKey = clientKey.toLowerCase().replace(/[^a-z0-9-]/g, "-");
  return `wryxhub-${safeKey}`.slice(0, 64);
}

function sameParticipant(
  row: { email?: string; name: string },
  caller: { email?: string; name: string },
) {
  const email = caller.email?.trim().toLocaleLowerCase();
  if (email && row.email && row.email.trim().toLocaleLowerCase() === email) {
    return true;
  }
  return sameName(row.name, caller.name);
}

async function ensureVoiceCall(
  ctx: WriteCtx,
  zone: VoiceZone,
  caller: Caller,
  requestedKey?: string,
  avatar?: string,
) {
  const clientKey = requestedKey?.trim() || `voice-${zone.externalId}`;
  const now = Date.now();
  let call = await ctx.db
    .query("callRooms")
    .withIndex("by_client_key", (q) => q.eq("clientKey", clientKey))
    .unique();

  if (!call) {
    const callId = await ctx.db.insert("callRooms", {
      clientKey,
      kind: "voice",
      scope: "voice-channel",
      title: zone.name,
      zoneExternalId: zone.externalId,
      webrtcRoomName: toRoomName(clientKey),
      maxParticipants: MAX_MESH_PARTICIPANTS,
      status: "live",
      startedBy: caller.name,
      startedByEmail: caller.email,
      startedAt: now,
      lastActivityAt: now,
    });
    call = await ctx.db.get(callId);
  } else if (call.status === "ended") {
    await ctx.db.patch(call._id, {
      status: "live",
      endedAt: undefined,
      endedBy: undefined,
      lastActivityAt: now,
    });
  }

  if (!call) throw new Error("Could not open voice channel");

  const participants = await ctx.db
    .query("callParticipants")
    .withIndex("by_call", (q) => q.eq("callRoomId", call._id))
    .collect();
  const mine = participants.find((row) => sameParticipant(row, caller));
  if (mine) {
    await ctx.db.patch(mine._id, {
      status: "joined",
      joinedAt: now,
      leftAt: undefined,
      lastSeenAt: now,
      ...(avatar ? { avatar } : {}),
    });
  } else {
    await ctx.db.insert("callParticipants", {
      callRoomId: call._id,
      name: caller.name,
      email: caller.email,
      avatar,
      role: sameName(call.startedBy, caller.name) ? "host" : "guest",
      status: "joined",
      isMuted: false,
      isCameraOn: false,
      isScreenSharing: false,
      joinedAt: now,
      lastSeenAt: now,
    });
  }
  await ctx.db.patch(call._id, { status: "live", lastActivityAt: now });
  return call;
}

export const list = query({
  args: { zoneExternalId: v.optional(v.string()), ...callerArgs },
  handler: async (ctx, args) => {
    const caller = await resolveCaller(ctx, args);
    if (!caller) return [];
    const query = ctx.db.query("voiceChannelPresence");
    const rows = args.zoneExternalId
      ? await query
          .withIndex("by_zone", (q) =>
            q.eq("zoneExternalId", args.zoneExternalId!),
          )
          .collect()
      : await query.collect();
    const now = Date.now();
    return rows.filter(
      (row) => row.status === "joined" && now - row.updatedAt < PRESENCE_TTL_MS,
    );
  },
});

export const join = mutation({
  args: {
    zoneExternalId: v.string(),
    zoneName: v.optional(v.string()),
    callClientKey: v.optional(v.string()),
    avatar: v.optional(v.string()),
    ...callerArgs,
  },
  handler: async (ctx, args) => {
    const caller = await resolveCaller(ctx, args);
    if (!caller) throw new Error("You must be signed in to join a voice channel");
    // Zones are local-first: built-in catalog zones may never have been pushed
    // to Convex. Use the catalog row when it exists (it can carry an email
    // allowlist), otherwise open the call under the external id the UI sent.
    const zoneRow = await ctx.db
      .query("zones")
      .withIndex("by_external_id", (q) => q.eq("externalId", args.zoneExternalId))
      .unique();
    if (zoneRow) {
      await assertZoneAccess(ctx, args.zoneExternalId, caller);
    }
    const zone: VoiceZone = {
      externalId: args.zoneExternalId,
      name: zoneRow?.name ?? args.zoneName?.trim() ?? "Voice channel",
    };
    const call = await ensureVoiceCall(
      ctx,
      zone,
      caller,
      args.callClientKey,
      args.avatar,
    );
    const now = Date.now();
    const rows = await ctx.db
      .query("voiceChannelPresence")
      .withIndex("by_zone", (q) => q.eq("zoneExternalId", args.zoneExternalId))
      .collect();
    const mine = rows.find((row) => sameParticipant(row, caller));
    if (mine) {
      await ctx.db.patch(mine._id, {
        status: "joined",
        name: caller.name,
        email: caller.email,
        avatar: args.avatar ?? mine.avatar,
        callClientKey: call.clientKey,
        updatedAt: now,
      });
      return mine._id;
    }
    return await ctx.db.insert("voiceChannelPresence", {
      zoneExternalId: args.zoneExternalId,
      name: caller.name,
      email: caller.email,
      avatar: args.avatar,
      status: "joined",
      isMuted: false,
      isDeafened: false,
      isCameraOn: false,
      isScreenSharing: false,
      callClientKey: call.clientKey,
      updatedAt: now,
    });
  },
});

/** Keeps a silent listener visible and prunes stale presence rows. */
export const heartbeat = mutation({
  args: { zoneExternalId: v.string(), ...callerArgs },
  handler: async (ctx, args) => {
    const caller = await resolveCaller(ctx, args);
    if (!caller) return;
    const rows = await ctx.db
      .query("voiceChannelPresence")
      .withIndex("by_zone", (q) => q.eq("zoneExternalId", args.zoneExternalId))
      .collect();
    const now = Date.now();
    const mine = rows.find(
      (row) => row.status === "joined" && sameParticipant(row, caller),
    );
    if (mine) {
      await ctx.db.patch(mine._id, { updatedAt: now });
      const call = await ctx.db
        .query("callRooms")
        .withIndex("by_client_key", (q) =>
          q.eq("clientKey", mine.callClientKey ?? `voice-${args.zoneExternalId}`),
        )
        .unique();
      if (call) {
        const participants = await ctx.db
          .query("callParticipants")
          .withIndex("by_call", (q) => q.eq("callRoomId", call._id))
          .collect();
        const person = participants.find((row) => sameParticipant(row, caller));
        if (person && person.status === "joined") {
          await ctx.db.patch(person._id, { lastSeenAt: now });
        }
      }
    }
    // Mark dropped sessions as left (other rows in this zone only).
    for (const row of rows) {
      if (row.status === "joined" && now - row.updatedAt >= PRESENCE_TTL_MS) {
        await ctx.db.patch(row._id, { status: "left", updatedAt: now });
        if (row.callClientKey) {
          await leaveCallMembership(ctx, row.callClientKey, row);
        }
      }
    }
  },
});

async function leaveCallMembership(
  ctx: WriteCtx,
  clientKey: string,
  person: { name: string; email?: string },
) {
  const call = await ctx.db
    .query("callRooms")
    .withIndex("by_client_key", (q) => q.eq("clientKey", clientKey))
    .unique();
  if (!call) return;
  const participants = await ctx.db
    .query("callParticipants")
    .withIndex("by_call", (q) => q.eq("callRoomId", call._id))
    .collect();
  const target = participants.find((row) => sameParticipant(row, person));
  if (!target) return;
  await ctx.db.patch(target._id, {
    status: "left",
    leftAt: Date.now(),
    isScreenSharing: false,
  });
}

export const leave = mutation({
  args: { zoneExternalId: v.string(), ...callerArgs },
  handler: async (ctx, args) => {
    const caller = await resolveCaller(ctx, args);
    if (!caller) return;
    const rows = await ctx.db
      .query("voiceChannelPresence")
      .withIndex("by_zone", (q) => q.eq("zoneExternalId", args.zoneExternalId))
      .collect();
    const mine = rows.find((row) => sameParticipant(row, caller));
    if (!mine) return;
    const now = Date.now();
    await ctx.db.patch(mine._id, {
      status: "left",
      isScreenSharing: false,
      updatedAt: now,
    });
    await leaveCallMembership(
      ctx,
      mine.callClientKey ?? `voice-${args.zoneExternalId}`,
      caller,
    );
  },
});

export const setMedia = mutation({
  args: {
    zoneExternalId: v.string(),
    isMuted: v.optional(v.boolean()),
    isDeafened: v.optional(v.boolean()),
    isCameraOn: v.optional(v.boolean()),
    isScreenSharing: v.optional(v.boolean()),
    ...callerArgs,
  },
  handler: async (ctx, args) => {
    const caller = await resolveCaller(ctx, args);
    if (!caller) return;
    const rows = await ctx.db
      .query("voiceChannelPresence")
      .withIndex("by_zone", (q) => q.eq("zoneExternalId", args.zoneExternalId))
      .collect();
    const mine = rows.find(
      (row) => row.status === "joined" && sameParticipant(row, caller),
    );
    if (!mine) return;
    const now = Date.now();
    await ctx.db.patch(mine._id, {
      ...(args.isMuted === undefined ? {} : { isMuted: args.isMuted }),
      ...(args.isDeafened === undefined ? {} : { isDeafened: args.isDeafened }),
      ...(args.isCameraOn === undefined ? {} : { isCameraOn: args.isCameraOn }),
      ...(args.isScreenSharing === undefined
        ? {}
        : { isScreenSharing: args.isScreenSharing }),
      updatedAt: now,
    });
    const clientKey = mine.callClientKey ?? `voice-${args.zoneExternalId}`;
    const call = await ctx.db
      .query("callRooms")
      .withIndex("by_client_key", (q) => q.eq("clientKey", clientKey))
      .unique();
    if (!call) return;
    const participants = await ctx.db
      .query("callParticipants")
      .withIndex("by_call", (q) => q.eq("callRoomId", call._id))
      .collect();
    const person = participants.find((row) => sameParticipant(row, caller));
    if (!person) return;
    await ctx.db.patch(person._id, {
      ...(args.isMuted === undefined ? {} : { isMuted: args.isMuted }),
      ...(args.isCameraOn === undefined ? {} : { isCameraOn: args.isCameraOn }),
      ...(args.isScreenSharing === undefined
        ? {}
        : { isScreenSharing: args.isScreenSharing }),
      lastSeenAt: now,
    });
  },
});

// Re-exported to avoid unused type warning when Id/Doc imports change.
export type VoiceChannelIds = {
  zone: Id<"zones">;
  call: Id<"callRooms">;
};
