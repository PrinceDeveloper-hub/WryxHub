import { mutation, query } from "../../_shared/stub.ts";
import type { MutationCtx, QueryCtx } from "../../_shared/stub.ts";
import type { Doc, Id } from "../../_shared/stub.ts";
import { v } from "../../_shared/stub.ts";
import {
  buildMutualContext,
  displayUsername,
  ensureActorUser,
  findActorUser,
  findUserByIdentifier,
  initialsFor,
  normalizeEmail,
  normalizeUsername,
  toPublicProfile,
  type ActorInput,
  type PublicUserProfile,
} from "./lib/userHelpers.ts";

const actorFields = {
  email: v.optional(v.string()),
  name: v.optional(v.string()),
  username: v.optional(v.string()),
  avatarUrl: v.optional(v.string()),
  ownerKey: v.optional(v.string()),
};

function formatClock(ts: number) {
  const date = new Date(ts);
  const hours = date.getUTCHours();
  const minutes = date.getUTCMinutes();
  const suffix = hours >= 12 ? "PM" : "AM";
  const displayHour = hours % 12 || 12;
  return `${displayHour}:${String(minutes).padStart(2, "0")} ${suffix}`;
}

async function findFriendship(
  ctx: { db: QueryCtx["db"] },
  userId: Id<"users">,
  friendId: Id<"users">,
) {
  const rows = await ctx.db
    .query("friendships")
    .withIndex("by_pair", (q) => q.eq("userId", userId).eq("friendId", friendId))
    .collect();
  return rows[0] ?? null;
}

async function areFriends(
  ctx: { db: QueryCtx["db"] },
  a: Id<"users">,
  b: Id<"users">,
) {
  return Boolean((await findFriendship(ctx, a, b)) || (await findFriendship(ctx, b, a)));
}

async function addFriendship(
  ctx: { db: MutationCtx["db"] },
  a: Id<"users">,
  b: Id<"users">,
) {
  const now = Date.now();
  if (!(await findFriendship(ctx, a, b))) {
    await ctx.db.insert("friendships", { userId: a, friendId: b, createdAt: now });
  }
  if (!(await findFriendship(ctx, b, a))) {
    await ctx.db.insert("friendships", { userId: b, friendId: a, createdAt: now });
  }
}

async function ensureDmThreads(
  ctx: { db: MutationCtx["db"] },
  a: Doc<"users">,
  b: Doc<"users">,
) {
  const now = Date.now();
  const pairKey = [a._id, b._id].sort().join("-");
  // One shared thread per friendship. Both friends read and write the same
  // row (so each sees the other's messages); participantOwnerKeys lists the
  // two accounts allowed to access it.
  const externalId = `dm-${pairKey}`;
  const ownerKeyA = a.ownerKey ?? a.emailNormalized ?? (normalizeEmail(a.email) || String(a._id));
  const ownerKeyB = b.ownerKey ?? b.emailNormalized ?? (normalizeEmail(b.email) || String(b._id));
  const participantOwnerKeys = Array.from(
    new Set([ownerKeyA, ownerKeyB].filter((key): key is string => Boolean(key))),
  );

  const existing = await ctx.db
    .query("inboxThreads")
    .withIndex("by_external_id", (q) => q.eq("externalId", externalId))
    .unique();
  if (existing) {
    const merged = Array.from(
      new Set([
        ...(existing.participantOwnerKeys ?? []),
        ...participantOwnerKeys,
        ...(existing.ownerKey ? [existing.ownerKey] : []),
      ]),
    );
    const missingKeys =
      !existing.participantOwnerKeys ||
      merged.length !== existing.participantOwnerKeys.length;
    const missingUsers = !existing.dmUserIds || existing.dmUserIds.length < 2;
    const needsMemberUserIds = existing.members.some((member) => !member.userId);
    if (missingKeys || missingUsers || needsMemberUserIds) {
      const members = needsMemberUserIds
        ? existing.members.map((member) => {
            const user = [a, b].find(
              (candidate) =>
                candidate.name.trim().toLowerCase() ===
                member.name.trim().toLowerCase(),
            );
            const name = user?.name ?? member.name;
            return {
              ...(user ? { userId: user._id } : {}),
              name,
              initials: initialsFor(name),
              ...(member.role ? { role: member.role } : {}),
            };
          })
        : existing.members;
      await ctx.db.patch(existing._id, {
        ...(missingKeys ? { participantOwnerKeys: merged } : {}),
        ...(missingUsers ? { dmUserIds: [a._id, b._id] } : {}),
        ...(needsMemberUserIds ? { members } : {}),
      });
    }
    return;
  }

  const nameA = a.name || normalizeEmail(a.email).split("@")[0] || "Member";
  const nameB = b.name || normalizeEmail(b.email).split("@")[0] || "Member";
  const welcome = "You are now friends — say hi!";
  const threadId = await ctx.db.insert("inboxThreads", {
    externalId,
    ownerKey: participantOwnerKeys[0],
    participantOwnerKeys,
    kind: "dm",
    title: nameB,
    initials: initialsFor(nameB),
    tag: "Direct",
    tagStyleClass: "bg-dark-tertiary-container text-dark-on-tertiary-container",
    category: "direct",
    dmUserIds: [a._id, b._id],
    channelLabel: "Direct",
    summary: welcome,
    lastMessageAt: now,
    unreadCount: 0,
    muted: false,
    members: [
      {
        userId: a._id,
        name: nameA,
        initials: initialsFor(nameA),
        role: "friend",
      },
      {
        userId: b._id,
        name: nameB,
        initials: initialsFor(nameB),
        role: "friend",
      },
    ],
    createdAt: now,
    updatedAt: now,
  });

  await ctx.db.insert("inboxMessages", {
    threadId,
    authorName: "System",
    text: welcome,
    kind: "system",
    timestamp: formatClock(now),
    createdAt: now,
  });
}

async function notifyUser(
  ctx: { db: MutationCtx["db"] },
  userId: Id<"users">,
  type: "friend_request" | "friend_accepted",
  title: string,
  body: string,
  data?: unknown,
) {
  await ctx.db.insert("notifications", {
    userId,
    type,
    title,
    body,
    data,
    createdAt: Date.now(),
  });
}

// ============ Queries =================

/** Live friends list with presence, profile info and mutual counts. */
export const getFriendsList = query({
  args: actorFields,
  handler: async (ctx, args) => {
    try {
      const actor = await findActorUser(ctx, args as ActorInput);
      if (!actor) return [];
      const rows = await ctx.db
        .query("friendships")
        .withIndex("by_user", (q) => q.eq("userId", actor._id))
        .collect();
      const mutual = await buildMutualContext(ctx, actor);
      const profiles: PublicUserProfile[] = [];
      for (const row of rows) {
        const friend = await ctx.db.get(row.friendId);
        if (!friend) continue;
        profiles.push(await toPublicProfile(friend, mutual));
      }
      const rank = (status: string) =>
        status === "online" ? 0 : status === "idle" ? 1 : status === "dnd" ? 2 : 3;
      return profiles.sort(
        (left, right) =>
          rank(left.status) - rank(right.status) ||
          left.name.localeCompare(right.name),
      );
    } catch (error) {
      console.warn('[wryxhub-api] getFriendsList handler error:', error);
      return [];
    }
  },
});

/** Live incoming and outgoing pending friend requests. */
export const getPendingRequests = query({
  args: actorFields,
  handler: async (ctx, args) => {
    try {
      const actor = await findActorUser(ctx, args as ActorInput);
      if (!actor) return { incoming: [], outgoing: [] };
      const mutual = await buildMutualContext(ctx, actor);
      const [incomingRows, outgoingRows] = await Promise.all([
        ctx.db
          .query("friendRequests")
          .withIndex("by_receiver_status", (q) =>
            q.eq("receiverId", actor._id).eq("status", "pending"),
          )
          .collect(),
        ctx.db
          .query("friendRequests")
          .withIndex("by_sender_status", (q) =>
            q.eq("senderId", actor._id).eq("status", "pending"),
          )
          .collect(),
      ]);

      const mapRequest = async (
        row: Doc<"friendRequests">,
        direction: "incoming" | "outgoing",
      ) => {
        const otherId = direction === "incoming" ? row.senderId : row.receiverId;
        const other = await ctx.db.get(otherId);
        if (!other) return null;
        return {
          id: row._id,
          direction,
          status: row.status,
          createdAt: row.createdAt,
          user: await toPublicProfile(other, mutual),
        };
      };

      const incoming = (
        await Promise.all(incomingRows.map((row) => mapRequest(row, "incoming")))
      ).filter(Boolean);
      const outgoing = (
        await Promise.all(outgoingRows.map((row) => mapRequest(row, "outgoing")))
      ).filter(Boolean);
      return { incoming, outgoing };
    } catch (error) {
      console.warn('[wryxhub-api] getPendingRequests handler error:', error);
      return { incoming: [], outgoing: [] };
    }
  },
});

/** Live user suggestions ranked by mutual zones/crews and recent activity. */
export const getSuggestedUsers = query({
  args: {
    ...actorFields,
    searchQuery: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const actor = await findActorUser(ctx, args as ActorInput);
    if (!actor) return [];
    const mutual = await buildMutualContext(ctx, actor);
    const allUsers = await ctx.db.query("users").collect();

    // Accepted friendships and pending requests must not appear again as
    // suggestions (e.g. an accepted friend showing in both categories).
    const excludedUserIds = new Set<string>([String(actor._id)]);
    const friendRows = await ctx.db
      .query("friendships")
      .withIndex("by_user", (q) => q.eq("userId", actor._id))
      .collect();
    for (const row of friendRows) excludedUserIds.add(String(row.friendId));
    const [incomingPending, outgoingPending] = await Promise.all([
      ctx.db
        .query("friendRequests")
        .withIndex("by_receiver_status", (q) =>
          q.eq("receiverId", actor._id).eq("status", "pending"),
        )
        .collect(),
      ctx.db
        .query("friendRequests")
        .withIndex("by_sender_status", (q) =>
          q.eq("senderId", actor._id).eq("status", "pending"),
        )
        .collect(),
    ]);
    for (const request of incomingPending) excludedUserIds.add(String(request.senderId));
    for (const request of outgoingPending) excludedUserIds.add(String(request.receiverId));

    const queryText = normalizeUsername(args.searchQuery ?? "").replace(/[^a-z0-9_.@-]/g, "");
    const rawQuery = (args.searchQuery ?? "").trim().toLowerCase().replace(/^@/, "");

    const matches: Array<{ user: Doc<"users">; profile: PublicUserProfile }> = [];
    for (const user of allUsers) {
      if (excludedUserIds.has(String(user._id))) continue;
      if (rawQuery) {
        const haystack = [
          normalizeUsername(user.username),
          normalizeUsername(user.usernameLower),
          normalizeEmail(user.email),
          normalizeEmail(user.name),
          normalizeUsername(user.name),
        ].join(" ");
        if (!haystack.includes(rawQuery) && !haystack.includes(queryText)) continue;
      }
      matches.push({ user, profile: await toPublicProfile(user, mutual) });
    }

    return matches
      .sort((left, right) => {
        const mutualLeft = left.profile.mutualZones + left.profile.mutualCrews;
        const mutualRight = right.profile.mutualZones + right.profile.mutualCrews;
        return (
          mutualRight - mutualLeft ||
          (right.user.lastSeenAt ?? 0) - (left.user.lastSeenAt ?? 0) ||
          left.user.name.localeCompare(right.user.name)
        );
      })
      .slice(0, 100)
      .map((entry) => entry.profile);
  },
});

// ============ Mutations =================

/** Send a friend request by username/email or user id. */
export const sendFriendRequest = mutation({
  args: {
    ...actorFields,
    identifier: v.optional(v.string()),
    targetUserId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const sender = await ensureActorUser(ctx, args as ActorInput);
    let target: Doc<"users"> | null = null;
    if (args.targetUserId) {
      const normalizedId = ctx.db.normalizeId("users", args.targetUserId);
      if (normalizedId) target = await ctx.db.get(normalizedId);
    }
    if (!target && args.identifier) {
      target = await findUserByIdentifier(ctx, args.identifier);
    }
    if (!target) {
      return { status: "not_found", message: "User not found" };
    }
    if (String(target._id) === String(sender._id)) {
      return { status: "self", message: "You cannot add yourself" };
    }
    if (await areFriends(ctx, sender._id, target._id)) {
      return { status: "already_friends", message: "Already friends" };
    }

    const now = Date.now();
    const reverse = await ctx.db
      .query("friendRequests")
      .withIndex("by_pair", (q) => q.eq("senderId", target._id).eq("receiverId", sender._id))
      .collect();
    const incomingPending = reverse.find((request) => request.status === "pending");
    if (incomingPending) {
      await ctx.db.patch(incomingPending._id, { status: "accepted", updatedAt: now });
      await addFriendship(ctx, sender._id, target._id);
      await ensureDmThreads(ctx, sender, target);
      await notifyUser(
        ctx,
        target._id,
        "friend_accepted",
        "Friend request accepted",
        `${sender.name} accepted your friend request.`,
      );
      return { status: "accepted", message: `You and ${target.name} are now friends` };
    }

    const outgoing = await ctx.db
      .query("friendRequests")
      .withIndex("by_pair", (q) => q.eq("senderId", sender._id).eq("receiverId", target._id))
      .collect();
    if (outgoing.some((request) => request.status === "pending")) {
      return { status: "already_sent", message: "Request already sent" };
    }

    const existingDeclined = outgoing.find(
      (request) => request.status === "declined" || request.status === "blocked",
    );
    if (existingDeclined) {
      await ctx.db.patch(existingDeclined._id, { status: "pending", updatedAt: now });
    } else {
      await ctx.db.insert("friendRequests", {
        senderId: sender._id,
        receiverId: target._id,
        status: "pending",
        createdAt: now,
        updatedAt: now,
      });
    }
    await notifyUser(
      ctx,
      target._id,
      "friend_request",
      "New friend request",
      `${sender.name} sent you a friend request.`,
      { senderId: sender._id },
    );
    return { status: "sent", message: `Friend request sent to ${target.name}` };
  },
});

async function respondToRequest(
  ctx: MutationCtx,
  actor: Doc<"users">,
  requestId: Id<"friendRequests">,
  action: "accept" | "decline" | "cancel",
) {
  const request = await ctx.db.get(requestId);
  if (!request) throw new Error("Friend request not found");
  if (request.status !== "pending") {
    return { status: request.status, message: "This request is no longer pending" };
  }
  const now = Date.now();

  if (action === "cancel") {
    if (String(request.senderId) !== String(actor._id)) {
      throw new Error("Only the sender can cancel this request");
    }
    await ctx.db.patch(request._id, { status: "declined", updatedAt: now });
    return { status: "cancelled", message: "Friend request cancelled" };
  }

  if (String(request.receiverId) !== String(actor._id)) {
    throw new Error("Only the receiver can respond to this request");
  }

  if (action === "decline") {
    await ctx.db.patch(request._id, { status: "declined", updatedAt: now });
    return { status: "declined", message: "Friend request declined" };
  }

  const sender = await ctx.db.get(request.senderId);
  if (!sender) throw new Error("Sender account not found");
  await ctx.db.patch(request._id, { status: "accepted", updatedAt: now });
  await addFriendship(ctx, actor._id, sender._id);
  await ensureDmThreads(ctx, actor, sender);
  await notifyUser(
    ctx,
    sender._id,
    "friend_accepted",
    "Friend request accepted",
    `@${displayUsername(actor)} accepted your friend request.`,
  );
  return { status: "accepted", message: `You and ${sender.name} are now friends` };
}

/** Accept, decline, or cancel (sender) a friend request. */
export const respondToFriendRequest = mutation({
  args: {
    ...actorFields,
    requestId: v.id("friendRequests"),
    action: v.union(v.literal("accept"), v.literal("decline"), v.literal("cancel")),
  },
  handler: async (ctx, args) => {
    const actor = await ensureActorUser(ctx, args as ActorInput);
    return await respondToRequest(ctx, actor, args.requestId, args.action);
  },
});

/**
 * Opens (or creates) the shared DM thread for an accepted friendship. Lets the
 * Friends screen "Message" button work for friendships made before shared DM
 * threads existed.
 */
export const ensureDmThread = mutation({
  args: { ...actorFields, friendUserId: v.string() },
  handler: async (ctx, args) => {
    const actor = await ensureActorUser(ctx, args as ActorInput);
    let target: Doc<"users"> | null = null;
    if (args.friendUserId) {
      const normalizedId = ctx.db.normalizeId("users", args.friendUserId);
      if (normalizedId) target = await ctx.db.get(normalizedId);
      if (!target) target = await ctx.db.get(args.friendUserId);
    }
    if (!target) return { status: "not_found", message: "Friend account not found" };
    if (String(target._id) === String(actor._id)) {
      return { status: "self", message: "You cannot message yourself" };
    }
    if (!(await areFriends(ctx, actor._id, target._id))) {
      return { status: "forbidden", message: "Accept friend request first to message or call" };
    }
    await ensureDmThreads(ctx, actor, target);
    const pairKey = [actor._id, target._id].map(String).sort().join("-");
    return {
      status: "ok",
      message: "Conversation ready",
      threadId: `dm-${pairKey}`,
    };
  },
});

/** Receiver accepts an incoming friend request. */
export const acceptFriendRequest = mutation({
  args: { ...actorFields, requestId: v.id("friendRequests") },
  handler: async (ctx, args) => {
    const actor = await ensureActorUser(ctx, args as ActorInput);
    return await respondToRequest(ctx, actor, args.requestId, "accept");
  },
});

/** Receiver declines an incoming friend request. */
export const declineFriendRequest = mutation({
  args: { ...actorFields, requestId: v.id("friendRequests") },
  handler: async (ctx, args) => {
    const actor = await ensureActorUser(ctx, args as ActorInput);
    return await respondToRequest(ctx, actor, args.requestId, "decline");
  },
});

/** Sender cancels an outgoing pending friend request. */
export const cancelFriendRequest = mutation({
  args: { ...actorFields, requestId: v.id("friendRequests") },
  handler: async (ctx, args) => {
    const actor = await ensureActorUser(ctx, args as ActorInput);
    return await respondToRequest(ctx, actor, args.requestId, "cancel");
  },
});

/** Remove a friend and both directions of the friendship row. */
export const removeFriend = mutation({
  args: {
    ...actorFields,
    friendId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const actor = await ensureActorUser(ctx, args as ActorInput);
    const forward = await ctx.db
      .query("friendships")
      .withIndex("by_pair", (q) => q.eq("userId", actor._id).eq("friendId", args.friendId))
      .collect();
    const reverse = await ctx.db
      .query("friendships")
      .withIndex("by_pair", (q) => q.eq("userId", args.friendId).eq("friendId", actor._id))
      .collect();
    for (const row of [...forward, ...reverse]) await ctx.db.delete(row._id);
    return { removed: true };
  },
});
