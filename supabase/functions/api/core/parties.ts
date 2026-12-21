import { mutation, query } from "../../_shared/stub.ts";
import type { MutationCtx, QueryCtx } from "../../_shared/stub.ts";
import type { Doc, Id } from "../../_shared/stub.ts";
import { v } from "../../_shared/stub.ts";
import {
  PARTY_EMPTY_TTL_MS,
  PARTY_INVITE_TTL_MS,
  PARTY_MAX_CAPACITY,
  PARTY_MIN_CAPACITY,
  PARTY_MESSAGE_MAX_LENGTH,
  PARTY_MESSAGES_PER_MINUTE,
  canDeletePartyMessage,
  canEditPartyMessage,
  canEndParty,
  canInviteToParty,
  canLeaveParty,
  canManageParty,
  canRemovePartyMember,
  canTransferPartyOwnership,
  cleanPartyDescription,
  cleanPartyName,
  generatePartyExternalId,
  hasPartyCapacity,
  isPartyPresenceFresh,
  validatePartyCapacity,
  validatePartyDescription,
  validatePartyMessageText,
  validatePartyName,
  validatePartyVisibility,
  type PartyRole,
} from "../../_shared/partyRules.ts";
import {
  displayUsername,
  ensureActorUser,
  findActorUser,
  findUserByIdentifier,
  initialsFor,
  type ActorInput,
} from "./lib/userHelpers.ts";
import { resolveParticipant } from "../../_shared/participantResolver.ts";

/**
 * Real-time parties: persistent voice/video rooms on the native WebRTC mesh.
 *
 * A party's `externalId` is also the `callRooms.clientKey` of its media
 * session, so membership, moderation and chat live here while SDP/ICE
 * signaling stays in `convex/signaling.ts` (validated against call
 * participants). Roles are resolved server-side from `partyMembers` rows —
 * client-supplied roles are never trusted.
 */

const actorFields = {
  email: v.optional(v.string()),
  name: v.optional(v.string()),
  username: v.optional(v.string()),
  avatarUrl: v.optional(v.string()),
  ownerKey: v.optional(v.string()),
};

type ReadCtx = { db: QueryCtx["db"]; auth: QueryCtx["auth"] };
type WriteCtx = { db: MutationCtx["db"]; auth: MutationCtx["auth"] };

type ActionResult = { ok: boolean; message: string };

function clampCapacity(value: number) {
  return Math.max(PARTY_MIN_CAPACITY, Math.min(PARTY_MAX_CAPACITY, value));
}

function toRoomName(clientKey: string) {
  const safeKey = clientKey.toLowerCase().replace(/[^a-z0-9-]/g, "-");
  return `wryxhub-${safeKey}`.slice(0, 120);
}

async function findPartyByKey(ctx: ReadCtx, externalId: string) {
  return await ctx.db
    .query("partyRooms")
    .withIndex("by_external_id", (q) => q.eq("externalId", externalId))
    .unique();
}

async function findCallByKey(ctx: ReadCtx, clientKey: string) {
  return await ctx.db
    .query("callRooms")
    .withIndex("by_client_key", (q) => q.eq("clientKey", clientKey))
    .unique();
}

async function findMembership(ctx: ReadCtx, partyExternalId: string, userId: Id<"users">) {
  return await ctx.db
    .query("partyMembers")
    .withIndex("by_party_user", (q) =>
      q.eq("partyExternalId", partyExternalId).eq("userId", userId),
    )
    .unique();
}

async function listActiveMembers(ctx: ReadCtx, partyExternalId: string) {
  const rows = await ctx.db
    .query("partyMembers")
    .withIndex("by_party", (q) => q.eq("partyExternalId", partyExternalId))
    .collect();
  return rows.filter((row) => row.membershipStatus === "active");
}

async function countRecentRateLimited(
  ctx: ReadCtx,
  userId: Id<"users">,
  action: "create" | "invite",
  windowMs: number,
) {
  const since = Date.now() - windowMs;
  const rows = await ctx.db
    .query("partyRateLimits")
    .withIndex("by_user_action_created", (q) =>
      q.eq("userId", userId).eq("action", action),
    )
    .collect();
  return rows.filter((row) => row.createdAt >= since).length;
}

async function assertRateLimit(
  ctx: WriteCtx,
  userId: Id<"users">,
  action: "create" | "invite",
  limit: number,
) {
  const recent = await countRecentRateLimited(ctx, userId, action, 60 * 60 * 1000);
  if (recent >= limit) {
    return `Too many ${action} attempts. Try again in an hour.`;
  }
  await ctx.db.insert("partyRateLimits", { userId, action, createdAt: Date.now() });
  return null;
}

function memberView(
  member: Doc<"partyMembers">,
  now: number,
  selfUserId?: Id<"users"> | null,
) {
  return {
    userId: String(member.userId),
    name: member.name,
    email: member.email,
    avatar: member.avatar,
    initials: member.initials,
    role: member.role,
    status: member.membershipStatus,
    online: isPartyPresenceFresh(member.lastSeenAt, now),
    isSelf: selfUserId ? String(member.userId) === String(selfUserId) : false,
    joinedAt: member.joinedAt,
    lastSeenAt: member.lastSeenAt,
  };
}

function partySummary(
  party: Doc<"partyRooms">,
  activeMembers: Doc<"partyMembers">[],
  now: number,
  selfMembership: Doc<"partyMembers"> | null,
) {
  const onlineCount = activeMembers.filter((member) =>
    isPartyPresenceFresh(member.lastSeenAt, now),
  ).length;
  return {
    externalId: party.externalId,
    name: party.name,
    description: party.description,
    visibility: party.visibility,
    maxParticipants: party.maxParticipants,
    status: party.status,
    hostUserId: String(party.hostUserId),
    hostName: party.hostName,
    createdAt: party.createdAt,
    memberCount: activeMembers.length,
    onlineCount,
    joined: selfMembership?.membershipStatus === "active",
    myRole: (selfMembership?.role ?? null) as PartyRole | null,
  };
}

/** Ends the party's media room and clears its signaling rows. */
async function endCallRoom(ctx: WriteCtx, clientKey: string, endedBy: string) {
  const call = await findCallByKey(ctx, clientKey);
  if (!call || call.status === "ended") return;
  const now = Date.now();
  await ctx.db.patch(call._id, {
    status: "ended",
    endedAt: now,
    endedBy,
    lastActivityAt: now,
  });
  const signals = await ctx.db
    .query("callSignals")
    .withIndex("by_call_created", (q) => q.eq("callId", call._id))
    .collect();
  for (const signal of signals) await ctx.db.delete(signal._id);
}

/** Marks the caller's callParticipants row left and prunes their signals. */
async function detachFromCallRoom(
  ctx: WriteCtx,
  clientKey: string,
  identity: { name?: string; email?: string },
) {
  const call = await findCallByKey(ctx, clientKey);
  if (!call || call.status === "ended") return;
  const participants = await ctx.db
    .query("callParticipants")
    .withIndex("by_call", (q) => q.eq("callRoomId", call._id))
    .collect();
  const mine = resolveParticipant(participants, identity);
  if (mine && mine.status !== "left" && mine.status !== "declined") {
    const now = Date.now();
    await ctx.db.patch(mine._id, {
      status: "left",
      leftAt: now,
      isScreenSharing: false,
      lastSeenAt: now,
    });
    const signals = await ctx.db
      .query("callSignals")
      .withIndex("by_call_created", (q) => q.eq("callId", call._id))
      .collect();
    const mineId = String(mine._id);
    for (const signal of signals) {
      if (signal.senderId === mineId || signal.receiverId === mineId) {
        await ctx.db.delete(signal._id);
      }
    }
  }
  // When the last participant leaves, the room ends (the party itself stays
  // joinable; empty-party cleanup retires it later).
  const remaining = await ctx.db
    .query("callParticipants")
    .withIndex("by_call", (q) => q.eq("callRoomId", call._id))
    .collect();
  const stillJoined = remaining.filter((person) => person.status === "joined");
  if (stillJoined.length === 0) {
    await endCallRoom(ctx, clientKey, identity.name ?? "member");
  }
}

/** Ensures the party's media room exists (reviving an ended one). */
async function ensurePartyCallRoom(
  ctx: WriteCtx,
  party: Pick<
    Doc<"partyRooms">,
    "externalId" | "name" | "hostName" | "hostEmail" | "maxParticipants"
  >,
  host: Doc<"users">,
) {
  const now = Date.now();
  const existing = await findCallByKey(ctx, party.externalId);
  if (existing && existing.status !== "ended") return existing;
  const fields = {
    clientKey: party.externalId,
    kind: "video" as const,
    scope: "party" as const,
    title: party.name,
    startedBy: party.hostName,
    startedByEmail: party.hostEmail,
    startedAt: existing?.startedAt ?? now,
    lastActivityAt: now,
    status: "live" as const,
    webrtcRoomName: toRoomName(party.externalId),
    maxParticipants: clampCapacity(party.maxParticipants),
    endedAt: undefined,
    endedBy: undefined,
  };
  if (existing) {
    await ctx.db.patch(existing._id, fields);
    return { ...existing, ...fields };
  }
  const callId = await ctx.db.insert("callRooms", fields);
  // Host participant row so the owner's media session has a signaled identity.
  const existingParticipants = await ctx.db
    .query("callParticipants")
    .withIndex("by_call", (q) => q.eq("callRoomId", callId))
    .collect();
  const hostRow = resolveParticipant(existingParticipants, {
    name: host.name,
    email: host.email,
  });
  if (!hostRow) {
    await ctx.db.insert("callParticipants", {
      callRoomId: callId,
      name: host.name,
      email: host.email,
      avatar: host.avatarUrl ?? host.image,
      initials: initialsFor(displayUsername(host) || host.name),
      role: "host",
      status: "joined",
      isMuted: false,
      isCameraOn: true,
      isScreenSharing: false,
      joinedAt: now,
      lastSeenAt: now,
    });
  }
  return await ctx.db.get(callId);
}

/**
 * Retires live parties whose media room ended more than PARTY_EMPTY_TTL_MS ago
 * and whose members are all stale. Runs opportunistically (5% of writes) plus
 * on demand; never touches parties with a live room or fresh members.
 */
async function cleanupEmptyParties(ctx: WriteCtx) {
  const now = Date.now();
  const live = await ctx.db
    .query("partyRooms")
    .withIndex("by_status", (q) => q.eq("status", "live"))
    .collect();
  for (const party of live) {
    const call = await findCallByKey(ctx, party.externalId);
    if (call && call.status !== "ended") continue;
    const members = await listActiveMembers(ctx, party.externalId);
    const freshest = members.reduce(
      (latest, member) => Math.max(latest, member.lastSeenAt),
      0,
    );
    if (now - freshest < PARTY_EMPTY_TTL_MS) continue;
    await ctx.db.patch(party._id, {
      status: "ended",
      endedAt: now,
      endedBy: "system",
      updatedAt: now,
    });
  }
}

function maybeCleanup(ctx: WriteCtx) {
  if (Math.random() < 0.05) void cleanupEmptyParties(ctx);
}

// ============ Queries =================

export const listParties = query({
  args: actorFields,
  handler: async (ctx, args): Promise<ReturnType<typeof partySummary>[]> => {
    const actor = await findActorUser(ctx, args as ActorInput);
    const now = Date.now();
    const parties = await ctx.db
      .query("partyRooms")
      .withIndex("by_status", (q) => q.eq("status", "live"))
      .collect();
    const summaries = [];
    for (const party of parties) {
      const members = await listActiveMembers(ctx, party.externalId);
      const selfMembership = actor
        ? await findMembership(ctx, party.externalId, actor._id)
        : null;
      const joined = selfMembership?.membershipStatus === "active";
      // Private parties stay hidden from non-members, like private crews.
      if (party.visibility === "private" && !joined) continue;
      summaries.push(partySummary(party, members, now, selfMembership));
    }
    return summaries.sort((a, b) => b.createdAt - a.createdAt);
  },
});

export const getParty = query({
  args: { partyExternalId: v.string(), ...actorFields },
  handler: async (ctx, args) => {
    const actor = await findActorUser(ctx, args as ActorInput);
    const party = await findPartyByKey(ctx, args.partyExternalId);
    if (!party) return null;
    const now = Date.now();
    const members = await ctx.db
      .query("partyMembers")
      .withIndex("by_party", (q) => q.eq("partyExternalId", party.externalId))
      .collect();
    const selfMembership = actor
      ? await findMembership(ctx, party.externalId, actor._id)
      : null;
    const active = members.filter((row) => row.membershipStatus === "active");
    const joined = selfMembership?.membershipStatus === "active";
    // Private parties are only readable by their active members.
    if (party.visibility === "private" && !joined) return null;
    const role = (selfMembership?.role ?? null) as PartyRole | null;
    const call = await findCallByKey(ctx, party.externalId);
    return {
      ...partySummary(party, active, now, selfMembership),
      hostEmail: party.hostEmail,
      hostAvatar: party.hostAvatar,
      updatedAt: party.updatedAt,
      endedAt: party.endedAt,
      members: members
        .map((member) => memberView(member, now, actor?._id))
        .sort((a, b) => {
          if (a.status !== b.status) return a.status === "active" ? -1 : 1;
          if (a.role !== b.role) {
            const rank = { owner: 0, admin: 1, member: 2 } as const;
            return rank[a.role] - rank[b.role];
          }
          return a.name.localeCompare(b.name);
        }),
      callLive: Boolean(call && call.status !== "ended"),
      canManage: canManageParty(role) && joined,
      canInvite: canInviteToParty(role) && joined,
      canLeave: canLeaveParty(role) && joined,
      canEnd: canEndParty(role) && joined,
      canTransfer: canTransferPartyOwnership(role) && joined,
    };
  },
});

export const listPartyInvitations = query({
  args: actorFields,
  handler: async (ctx, args) => {
    const actor = await findActorUser(ctx, args as ActorInput);
    if (!actor) return [];
    const invitations = await ctx.db
      .query("partyInvitations")
      .withIndex("by_invitee", (q) => q.eq("inviteeId", actor._id))
      .collect();
    const now = Date.now();
    const views = [];
    for (const invitation of invitations) {
      if (invitation.status !== "pending") continue;
      if (invitation.expiresAt < now) continue;
      const party = await findPartyByKey(ctx, invitation.partyExternalId);
      if (!party || party.status !== "live") continue;
      const inviter = await ctx.db.get(invitation.inviterId);
      views.push({
        invitationId: String(invitation._id),
        partyExternalId: party.externalId,
        partyName: party.name,
        partyVisibility: party.visibility,
        inviterName: inviter?.name ?? "A member",
        createdAt: invitation.createdAt,
        expiresAt: invitation.expiresAt,
      });
    }
    return views.sort((a, b) => b.createdAt - a.createdAt);
  },
});

export const listPartyMessages = query({
  args: { partyExternalId: v.string(), ...actorFields },
  handler: async (ctx, args) => {
    const actor = await findActorUser(ctx, args as ActorInput);
    if (!actor) return [];
    const membership = await findMembership(ctx, args.partyExternalId, actor._id);
    // Chat is member-only: no membership, no history.
    if (!membership || membership.membershipStatus !== "active") return [];
    const role = membership.role as PartyRole;
    const rows = await ctx.db
      .query("partyMessages")
      .withIndex("by_party_created", (q) =>
        q.eq("partyExternalId", args.partyExternalId),
      )
      .take(500);
    const recent = rows.slice(-200);
    return recent.map((message) => {
      const deleted = Boolean(message.deletedAt);
      const isAuthor = String(message.authorUserId) === String(actor._id);
      return {
        id: String(message._id),
        authorUserId: String(message.authorUserId),
        authorName: message.authorName,
        authorAvatar: message.authorAvatar,
        authorInitials: message.authorInitials,
        text: message.text,
        createdAt: message.createdAt,
        editedAt: message.editedAt,
        deletedAt: message.deletedAt,
        canEdit: canEditPartyMessage({ actorRole: role, isAuthor, deleted }),
        canDelete: canDeletePartyMessage({ actorRole: role, isAuthor, deleted }),
      };
    });
  },
});

// ============ Mutations =================

export const createParty = mutation({
  args: {
    // `partyName` keeps the party title distinct from the actor's display name.
    partyName: v.string(),
    description: v.optional(v.string()),
    visibility: v.string(),
    maxMembers: v.number(),
    ...actorFields,
  },
  handler: async (ctx, args): Promise<ActionResult & { externalId?: string }> => {
    const actor = await ensureActorUser(ctx, args as ActorInput);
    const nameError = validatePartyName(args.partyName);
    if (nameError) return { ok: false, message: nameError };
    const descriptionError = validatePartyDescription(args.description);
    if (descriptionError) return { ok: false, message: descriptionError };
    const visibilityError = validatePartyVisibility(args.visibility);
    if (visibilityError) return { ok: false, message: visibilityError };
    const capacityError = validatePartyCapacity(args.maxMembers);
    if (capacityError) return { ok: false, message: capacityError };

    const limitError = await assertRateLimit(ctx, actor._id, "create", 10);
    if (limitError) return { ok: false, message: limitError };

    const now = Date.now();
    const externalId = generatePartyExternalId();
    const displayName = displayUsername(actor) || actor.name;
    const avatar = args.avatarUrl?.trim() || actor.avatarUrl || actor.image || undefined;
    await ctx.db.insert("partyRooms", {
      externalId,
      name: cleanPartyName(args.partyName),
      description: cleanPartyDescription(args.description) || undefined,
      visibility: args.visibility as "public" | "private",
      maxParticipants: clampCapacity(args.maxMembers),
      status: "live",
      hostUserId: actor._id,
      hostName: actor.name,
      hostEmail: actor.email,
      hostAvatar: avatar,
      createdAt: now,
      updatedAt: now,
    });
    await ctx.db.insert("partyMembers", {
      partyExternalId: externalId,
      userId: actor._id,
      name: actor.name,
      email: actor.email,
      avatar,
      initials: initialsFor(displayName || actor.name),
      role: "owner",
      membershipStatus: "active",
      joinedAt: now,
      lastSeenAt: now,
    });
    await ensurePartyCallRoom(
      ctx,
      {
        externalId,
        name: cleanPartyName(args.partyName),
        hostName: actor.name,
        hostEmail: actor.email,
        maxParticipants: clampCapacity(args.maxMembers),
      },
      actor,
    );
    maybeCleanup(ctx);
    return { ok: true, message: "Party created.", externalId };
  },
});

export const joinParty = mutation({
  args: { partyExternalId: v.string(), ...actorFields },
  handler: async (
    ctx,
    args,
  ): Promise<ActionResult & { externalId?: string; clientKey?: string }> => {
    const actor = await ensureActorUser(ctx, args as ActorInput);
    const party = await findPartyByKey(ctx, args.partyExternalId);
    if (!party) return { ok: false, message: "That party no longer exists." };
    if (party.status !== "live") return { ok: false, message: "That party has ended." };

    const now = Date.now();
    let membership = await findMembership(ctx, party.externalId, actor._id);
    const alreadyActive = membership?.membershipStatus === "active";

    if (!alreadyActive) {
      if (party.visibility === "private") {
        // Private parties require an invitation the invitee accepted or that
        // is still pending; the accept flow also activates membership.
        const invitations = await ctx.db
          .query("partyInvitations")
          .withIndex("by_party_invitee", (q) =>
            q.eq("partyExternalId", party.externalId).eq("inviteeId", actor._id),
          )
          .collect();
        const usable = invitations.find(
          (invitation) =>
            invitation.status === "pending" && invitation.expiresAt >= now,
        );
        if (!usable) {
          return { ok: false, message: "This party is private. Ask for an invite." };
        }
        await ctx.db.patch(usable._id, {
          status: "accepted",
          updatedAt: now,
        });
      }
      const activeMembers = await listActiveMembers(ctx, party.externalId);
      if (!hasPartyCapacity(activeMembers.length, party.maxParticipants)) {
        return { ok: false, message: "This party is full." };
      }
      if (membership) {
        await ctx.db.patch(membership._id, {
          membershipStatus: "active",
          leftAt: undefined,
          joinedAt: now,
          lastSeenAt: now,
          name: actor.name,
          email: actor.email,
          avatar: args.avatarUrl?.trim() || actor.avatarUrl || actor.image || membership.avatar,
        });
        membership = await ctx.db.get(membership._id);
      } else {
        const displayName = displayUsername(actor) || actor.name;
        const avatar = args.avatarUrl?.trim() || actor.avatarUrl || actor.image || undefined;
        await ctx.db.insert("partyMembers", {
          partyExternalId: party.externalId,
          userId: actor._id,
          name: actor.name,
          email: actor.email,
          avatar,
          initials: initialsFor(displayName || actor.name),
          role: "member",
          membershipStatus: "active",
          joinedAt: now,
          lastSeenAt: now,
        });
      }
    } else if (membership) {
      // Rejoin/refresh: keep the heartbeat and profile snapshot current.
      await ctx.db.patch(membership._id, {
        lastSeenAt: now,
        name: actor.name,
        email: actor.email,
      });
    }

    const hostUser =
      (await ctx.db.get(party.hostUserId)) ?? actor;
    await ensurePartyCallRoom(ctx, party, hostUser);
    await ensureCallParticipant(ctx, party, actor);
    maybeCleanup(ctx);
    return {
      ok: true,
      message: "Joined the party.",
      externalId: party.externalId,
      clientKey: party.externalId,
    };
  },
});

/** Inserts or refreshes the caller's callParticipants row for a party room. */
async function ensureCallParticipant(
  ctx: WriteCtx,
  party: Doc<"partyRooms">,
  actor: Doc<"users">,
) {
  const call = await findCallByKey(ctx, party.externalId);
  if (!call || call.status === "ended") return;
  const now = Date.now();
  const participants = await ctx.db
    .query("callParticipants")
    .withIndex("by_call", (q) => q.eq("callRoomId", call._id))
    .collect();
  const mine = resolveParticipant(participants, {
    name: actor.name,
    email: actor.email,
  });
  const limit = clampCapacity(party.maxParticipants);
  const activeCount = participants.filter(
    (person) => person.status === "joined" || person.status === "invited",
  ).length;
  if (mine && mine.status === "joined") {
    await ctx.db.patch(mine._id, { lastSeenAt: now });
    return;
  }
  if (mine) {
    // Rejoining a left/declined row in a full room is rejected, same as calls.
    if (activeCount >= limit) return;
    await ctx.db.patch(mine._id, {
      status: "joined",
      leftAt: undefined,
      lastSeenAt: now,
      isCameraOn: call.kind === "video",
    });
    return;
  }
  if (activeCount >= limit) return;
  await ctx.db.insert("callParticipants", {
    callRoomId: call._id,
    name: actor.name,
    email: actor.email,
    avatar: actor.avatarUrl ?? actor.image,
    initials: initialsFor(displayUsername(actor) || actor.name),
    role: String(party.hostUserId) === String(actor._id) ? "host" : "guest",
    status: "joined",
    isMuted: false,
    isCameraOn: call.kind === "video",
    isScreenSharing: false,
    joinedAt: now,
    lastSeenAt: now,
  });
}

export const leaveParty = mutation({
  args: { partyExternalId: v.string(), ...actorFields },
  handler: async (ctx, args): Promise<ActionResult> => {
    const actor = await ensureActorUser(ctx, args as ActorInput);
    const party = await findPartyByKey(ctx, args.partyExternalId);
    if (!party) return { ok: false, message: "That party no longer exists." };
    const membership = await findMembership(ctx, party.externalId, actor._id);
    if (!membership || membership.membershipStatus !== "active") {
      return { ok: false, message: "You are not in this party." };
    }
    if (!canLeaveParty(membership.role as PartyRole)) {
      return {
        ok: false,
        message: "Owners must transfer the party or end it instead of leaving.",
      };
    }
    const now = Date.now();
    await ctx.db.patch(membership._id, {
      membershipStatus: "left",
      leftAt: now,
      lastSeenAt: now,
    });
    await detachFromCallRoom(ctx, party.externalId, {
      name: actor.name,
      email: actor.email,
    });
    maybeCleanup(ctx);
    return { ok: true, message: "Left the party." };
  },
});

/** Presence heartbeat while a member is in the party room (15s cadence). */
export const heartbeatParty = mutation({
  args: { partyExternalId: v.string(), ...actorFields },
  handler: async (ctx, args): Promise<ActionResult> => {
    const actor = await findActorUser(ctx, args as ActorInput);
    if (!actor) return { ok: false, message: "Signed-in members only." };
    const membership = await findMembership(ctx, args.partyExternalId, actor._id);
    if (!membership || membership.membershipStatus !== "active") {
      return { ok: false, message: "You are not in this party." };
    }
    await ctx.db.patch(membership._id, { lastSeenAt: Date.now() });
    return { ok: true, message: "Presence updated." };
  },
});

export const updatePartySettings = mutation({
  args: {
    partyExternalId: v.string(),
    partyName: v.string(),
    description: v.optional(v.string()),
    visibility: v.string(),
    maxMembers: v.number(),
    ...actorFields,
  },
  handler: async (ctx, args): Promise<ActionResult> => {
    const actor = await ensureActorUser(ctx, args as ActorInput);
    const party = await findPartyByKey(ctx, args.partyExternalId);
    if (!party) return { ok: false, message: "That party no longer exists." };
    const membership = await findMembership(ctx, party.externalId, actor._id);
    if (!membership || membership.membershipStatus !== "active") {
      return { ok: false, message: "Only party members can edit settings." };
    }
    if (!canManageParty(membership.role as PartyRole)) {
      return { ok: false, message: "Only the owner or admins can edit settings." };
    }
    const nameError = validatePartyName(args.partyName);
    if (nameError) return { ok: false, message: nameError };
    const descriptionError = validatePartyDescription(args.description);
    if (descriptionError) return { ok: false, message: descriptionError };
    const visibilityError = validatePartyVisibility(args.visibility);
    if (visibilityError) return { ok: false, message: visibilityError };
    const capacityError = validatePartyCapacity(args.maxMembers);
    if (capacityError) return { ok: false, message: capacityError };
    const activeMembers = await listActiveMembers(ctx, party.externalId);
    if (args.maxMembers < activeMembers.length) {
      return {
        ok: false,
        message: `Capacity cannot be below the current ${activeMembers.length} member(s).`,
      };
    }
    const now = Date.now();
    await ctx.db.patch(party._id, {
      name: cleanPartyName(args.partyName),
      description: cleanPartyDescription(args.description) || undefined,
      visibility: args.visibility as "public" | "private",
      maxParticipants: clampCapacity(args.maxMembers),
      updatedAt: now,
    });
    // Keep the media room title in sync for new joins.
    const call = await findCallByKey(ctx, party.externalId);
    if (call && call.status !== "ended") {
      await ctx.db.patch(call._id, { title: cleanPartyName(args.partyName) });
    }
    return { ok: true, message: "Party settings saved." };
  },
});

export const setPartyMemberRole = mutation({
  args: {
    partyExternalId: v.string(),
    userId: v.string(),
    role: v.string(),
    ...actorFields,
  },
  handler: async (ctx, args): Promise<ActionResult> => {
    const actor = await ensureActorUser(ctx, args as ActorInput);
    const party = await findPartyByKey(ctx, args.partyExternalId);
    if (!party) return { ok: false, message: "That party no longer exists." };
    const membership = await findMembership(ctx, party.externalId, actor._id);
    if (!membership || membership.membershipStatus !== "active") {
      return { ok: false, message: "Only party members can manage roles." };
    }
    if (membership.role !== "owner") {
      return { ok: false, message: "Only the owner can change roles." };
    }
    if (args.role !== "admin" && args.role !== "member") {
      return { ok: false, message: "Choose admin or member." };
    }
    const target = await findMembership(ctx, party.externalId, args.userId as Id<"users">);
    if (!target || target.membershipStatus !== "active") {
      return { ok: false, message: "That member is not in the party." };
    }
    if (target.role === "owner") {
      return { ok: false, message: "The owner's role cannot be changed." };
    }
    await ctx.db.patch(target._id, { role: args.role as "admin" | "member" });
    await ctx.db.patch(party._id, { updatedAt: Date.now() });
    return { ok: true, message: "Role updated." };
  },
});

export const removePartyMember = mutation({
  args: {
    partyExternalId: v.string(),
    userId: v.string(),
    ...actorFields,
  },
  handler: async (ctx, args): Promise<ActionResult> => {
    const actor = await ensureActorUser(ctx, args as ActorInput);
    const party = await findPartyByKey(ctx, args.partyExternalId);
    if (!party) return { ok: false, message: "That party no longer exists." };
    const membership = await findMembership(ctx, party.externalId, actor._id);
    if (!membership || membership.membershipStatus !== "active") {
      return { ok: false, message: "Only party members can remove members." };
    }
    const target = await findMembership(ctx, party.externalId, args.userId as Id<"users">);
    if (!target || target.membershipStatus !== "active") {
      return { ok: false, message: "That member is not in the party." };
    }
    const allowed = canRemovePartyMember({
      actorRole: membership.role as PartyRole,
      targetRole: target.role as PartyRole,
      actorUserId: String(actor._id),
      targetUserId: String(target._id),
    });
    if (!allowed) {
      return { ok: false, message: "You cannot remove that member." };
    }
    const now = Date.now();
    await ctx.db.patch(target._id, {
      membershipStatus: "removed",
      leftAt: now,
      lastSeenAt: now,
    });
    await detachFromCallRoom(ctx, party.externalId, {
      name: target.name,
      email: target.email,
    });
    return { ok: true, message: "Member removed." };
  },
});

export const transferPartyOwnership = mutation({
  args: {
    partyExternalId: v.string(),
    userId: v.string(),
    ...actorFields,
  },
  handler: async (ctx, args): Promise<ActionResult> => {
    const actor = await ensureActorUser(ctx, args as ActorInput);
    const party = await findPartyByKey(ctx, args.partyExternalId);
    if (!party) return { ok: false, message: "That party no longer exists." };
    const membership = await findMembership(ctx, party.externalId, actor._id);
    if (!membership || membership.membershipStatus !== "active") {
      return { ok: false, message: "Only party members can transfer ownership." };
    }
    if (!canTransferPartyOwnership(membership.role as PartyRole)) {
      return { ok: false, message: "Only the owner can transfer the party." };
    }
    const target = await findMembership(ctx, party.externalId, args.userId as Id<"users">);
    if (!target || target.membershipStatus !== "active") {
      return { ok: false, message: "That member is not in the party." };
    }
    if (String(target.userId) === String(actor._id)) {
      return { ok: false, message: "You already own this party." };
    }
    const targetUser = await ctx.db.get(target.userId);
    const now = Date.now();
    await ctx.db.patch(target._id, { role: "owner" });
    await ctx.db.patch(membership._id, { role: "admin" });
    await ctx.db.patch(party._id, {
      hostUserId: target.userId,
      hostName: targetUser?.name ?? target.name,
      hostEmail: targetUser?.email ?? target.email,
      hostAvatar: targetUser?.avatarUrl ?? target.avatar,
      updatedAt: now,
    });
    return { ok: true, message: "Ownership transferred." };
  },
});

export const endParty = mutation({
  args: { partyExternalId: v.string(), ...actorFields },
  handler: async (ctx, args): Promise<ActionResult> => {
    const actor = await ensureActorUser(ctx, args as ActorInput);
    const party = await findPartyByKey(ctx, args.partyExternalId);
    if (!party) return { ok: false, message: "That party no longer exists." };
    const membership = await findMembership(ctx, party.externalId, actor._id);
    if (!membership || membership.membershipStatus !== "active") {
      return { ok: false, message: "Only party members can end the party." };
    }
    if (!canEndParty(membership.role as PartyRole)) {
      return { ok: false, message: "Only the owner can end the party." };
    }
    const now = Date.now();
    const members = await listActiveMembers(ctx, party.externalId);
    for (const member of members) {
      await ctx.db.patch(member._id, {
        membershipStatus: "left",
        leftAt: now,
        lastSeenAt: now,
      });
    }
    await endCallRoom(ctx, party.externalId, actor.name);
    await ctx.db.patch(party._id, {
      status: "ended",
      endedAt: now,
      endedBy: actor.name,
      updatedAt: now,
    });
    return { ok: true, message: "Party ended." };
  },
});

export const invitePartyMember = mutation({
  args: {
    partyExternalId: v.string(),
    inviteeUserId: v.optional(v.string()),
    identifier: v.optional(v.string()),
    ...actorFields,
  },
  handler: async (ctx, args): Promise<ActionResult & { inviteeName?: string }> => {
    const actor = await ensureActorUser(ctx, args as ActorInput);
    const party = await findPartyByKey(ctx, args.partyExternalId);
    if (!party) return { ok: false, message: "That party no longer exists." };
    if (party.status !== "live") return { ok: false, message: "That party has ended." };
    const membership = await findMembership(ctx, party.externalId, actor._id);
    if (!membership || membership.membershipStatus !== "active") {
      return { ok: false, message: "Only party members can invite." };
    }
    if (!canInviteToParty(membership.role as PartyRole)) {
      return { ok: false, message: "Only the owner or admins can invite." };
    }

    let invitee: Doc<"users"> | null = null;
    if (args.inviteeUserId) {
      invitee = await ctx.db.get(args.inviteeUserId as Id<"users">);
    } else if (args.identifier) {
      invitee = await findUserByIdentifier(ctx, args.identifier);
    }
    if (!invitee) return { ok: false, message: "No user matches that invite." };
    if (String(invitee._id) === String(actor._id)) {
      return { ok: false, message: "You are already in your own party." };
    }
    const existing = await findMembership(ctx, party.externalId, invitee._id);
    if (existing && existing.membershipStatus === "active") {
      return { ok: false, message: `${invitee.name} is already in the party.` };
    }
    const pending = await ctx.db
      .query("partyInvitations")
      .withIndex("by_party_invitee", (q) =>
        q.eq("partyExternalId", party.externalId).eq("inviteeId", invitee!._id),
      )
      .collect();
    if (
      pending.some(
        (invitation) => invitation.status === "pending" && invitation.expiresAt >= Date.now(),
      )
    ) {
      return { ok: false, message: "That member was already invited." };
    }

    const limitError = await assertRateLimit(ctx, actor._id, "invite", 60);
    if (limitError) return { ok: false, message: limitError };

    const now = Date.now();
    await ctx.db.insert("partyInvitations", {
      partyExternalId: party.externalId,
      inviterId: actor._id,
      inviteeId: invitee._id,
      inviteCode: generatePartyExternalId(now, Math.random()),
      status: "pending",
      expiresAt: now + PARTY_INVITE_TTL_MS,
      createdAt: now,
      updatedAt: now,
    });
    return { ok: true, message: `Invited ${invitee.name}.`, inviteeName: invitee.name };
  },
});

export const respondPartyInvitation = mutation({
  args: {
    invitationId: v.string(),
    action: v.string(),
    ...actorFields,
  },
  handler: async (ctx, args): Promise<ActionResult> => {
    const actor = await ensureActorUser(ctx, args as ActorInput);
    const invitations = await ctx.db
      .query("partyInvitations")
      .withIndex("by_invitee", (q) => q.eq("inviteeId", actor._id))
      .collect();
    const invitation = invitations.find(
      (row) => String(row._id) === args.invitationId,
    );
    if (!invitation) return { ok: false, message: "That invitation no longer exists." };
    if (invitation.status !== "pending") {
      return { ok: false, message: "That invitation was already answered." };
    }
    const now = Date.now();
    if (invitation.expiresAt < now) {
      await ctx.db.patch(invitation._id, { status: "expired", updatedAt: now });
      return { ok: false, message: "That invitation has expired." };
    }
    if (args.action === "decline") {
      await ctx.db.patch(invitation._id, { status: "declined", updatedAt: now });
      return { ok: true, message: "Invitation declined." };
    }
    if (args.action !== "accept") {
      return { ok: false, message: "Unknown invitation action." };
    }
    const party = await findPartyByKey(ctx, invitation.partyExternalId);
    if (!party || party.status !== "live") {
      return { ok: false, message: "That party has ended." };
    }
    const activeMembers = await listActiveMembers(ctx, party.externalId);
    const existing = await findMembership(ctx, party.externalId, actor._id);
    if (!existing || existing.membershipStatus !== "active") {
      if (!hasPartyCapacity(activeMembers.length, party.maxParticipants)) {
        return { ok: false, message: "This party is full." };
      }
    }
    await ctx.db.patch(invitation._id, { status: "accepted", updatedAt: now });
    if (!existing || existing.membershipStatus !== "active") {
      if (existing) {
        await ctx.db.patch(existing._id, {
          membershipStatus: "active",
          leftAt: undefined,
          joinedAt: now,
          lastSeenAt: now,
        });
      } else {
        const displayName = displayUsername(actor) || actor.name;
        const avatar = args.avatarUrl?.trim() || actor.avatarUrl || actor.image || undefined;
        await ctx.db.insert("partyMembers", {
          partyExternalId: party.externalId,
          userId: actor._id,
          name: actor.name,
          email: actor.email,
          avatar,
          initials: initialsFor(displayName || actor.name),
          role: "member",
          membershipStatus: "active",
          joinedAt: now,
          lastSeenAt: now,
        });
      }
    }
    return { ok: true, message: "Invitation accepted." };
  },
});

// ============ Party chat =================

export const sendPartyMessage = mutation({
  args: {
    partyExternalId: v.string(),
    text: v.string(),
    ...actorFields,
  },
  handler: async (ctx, args): Promise<ActionResult> => {
    const actor = await ensureActorUser(ctx, args as ActorInput);
    const membership = await findMembership(ctx, args.partyExternalId, actor._id);
    if (!membership || membership.membershipStatus !== "active") {
      return { ok: false, message: "Only party members can chat here." };
    }
    const textError = validatePartyMessageText(args.text);
    if (textError) return { ok: false, message: textError };
    // Per-author flood gate: at most PARTY_MESSAGES_PER_MINUTE lines per minute.
    const since = Date.now() - 60 * 1000;
    const recent = await ctx.db
      .query("partyMessages")
      .withIndex("by_party_created", (q) =>
        q.eq("partyExternalId", args.partyExternalId),
      )
      .take(200);
    const mineRecent = recent.filter(
      (message) =>
        message.authorUserId === actor._id &&
        message.createdAt >= since &&
        !message.deletedAt,
    ).length;
    if (mineRecent >= PARTY_MESSAGES_PER_MINUTE) {
      return { ok: false, message: "You're sending messages too fast." };
    }
    await ctx.db.insert("partyMessages", {
      partyExternalId: args.partyExternalId,
      authorUserId: actor._id,
      authorName: actor.name,
      authorAvatar: args.avatarUrl?.trim() || actor.avatarUrl || actor.image || undefined,
      authorInitials: initialsFor(displayUsername(actor) || actor.name),
      text: (args.text ?? "").trim().slice(0, PARTY_MESSAGE_MAX_LENGTH),
      createdAt: Date.now(),
    });
    return { ok: true, message: "Sent." };
  },
});

export const editPartyMessage = mutation({
  args: {
    partyExternalId: v.string(),
    messageId: v.string(),
    text: v.string(),
    ...actorFields,
  },
  handler: async (ctx, args): Promise<ActionResult> => {
    const actor = await ensureActorUser(ctx, args as ActorInput);
    const membership = await findMembership(ctx, args.partyExternalId, actor._id);
    if (!membership || membership.membershipStatus !== "active") {
      return { ok: false, message: "Only party members can edit messages." };
    }
    const message = await ctx.db.get(args.messageId as Id<"partyMessages">);
    if (
      !message ||
      message.partyExternalId !== args.partyExternalId
    ) {
      return { ok: false, message: "That message no longer exists." };
    }
    const deleted = Boolean(message.deletedAt);
    const isAuthor = String(message.authorUserId) === String(actor._id);
    if (
      !canEditPartyMessage({
        actorRole: membership.role as PartyRole,
        isAuthor,
        deleted,
      })
    ) {
      return { ok: false, message: "You cannot edit that message." };
    }
    const textError = validatePartyMessageText(args.text);
    if (textError) return { ok: false, message: textError };
    await ctx.db.patch(message._id, {
      text: (args.text ?? "").trim().slice(0, PARTY_MESSAGE_MAX_LENGTH),
      editedAt: Date.now(),
    });
    return { ok: true, message: "Message edited." };
  },
});

export const deletePartyMessage = mutation({
  args: {
    partyExternalId: v.string(),
    messageId: v.string(),
    ...actorFields,
  },
  handler: async (ctx, args): Promise<ActionResult> => {
    const actor = await ensureActorUser(ctx, args as ActorInput);
    const membership = await findMembership(ctx, args.partyExternalId, actor._id);
    if (!membership || membership.membershipStatus !== "active") {
      return { ok: false, message: "Only party members can delete messages." };
    }
    const message = await ctx.db.get(args.messageId as Id<"partyMessages">);
    if (!message || message.partyExternalId !== args.partyExternalId) {
      return { ok: false, message: "That message no longer exists." };
    }
    const deleted = Boolean(message.deletedAt);
    const isAuthor = String(message.authorUserId) === String(actor._id);
    if (
      !canDeletePartyMessage({
        actorRole: membership.role as PartyRole,
        isAuthor,
        deleted,
      })
    ) {
      return { ok: false, message: "You cannot delete that message." };
    }
    await ctx.db.patch(message._id, { deletedAt: Date.now() });
    return { ok: true, message: "Message deleted." };
  },
});

export const cleanupParties = mutation({
  args: {},
  handler: async (ctx): Promise<ActionResult> => {
    await cleanupEmptyParties(ctx);
    return { ok: true, message: "Cleanup ran." };
  },
});