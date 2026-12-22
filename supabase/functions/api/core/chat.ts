import { mutation, query } from "../../_shared/stub.ts";
import { v } from "../../_shared/stub.ts";
import { isOwnedBy, resolveOwnerKey } from "./lib/ownerKey.ts";
import * as crewBackend from "./lib/crews.ts";

const crewActorFields = {
  email: v.optional(v.string()),
  name: v.optional(v.string()),
  username: v.optional(v.string()),
  avatarUrl: v.optional(v.string()),
  ownerKey: v.optional(v.string()),
};

// Zone channels (Dashboard, Crew lobby, Dev zone) and discoverable crews.
// Shapes match ChatMessage / ZoneItem / DiscoverCrew in src/types.ts.

function formatClock(ts: number) {
  const date = new Date(ts);
  const hours = date.getUTCHours();
  const minutes = date.getUTCMinutes();
  const suffix = hours >= 12 ? "PM" : "AM";
  const displayHour = hours % 12 || 12;
  return `${displayHour}:${String(minutes).padStart(2, "0")} ${suffix}`;
}

// ============ Queries =================

export const listZones = query({
  args: { ownerKey: v.optional(v.string()) },
  handler: async (ctx, args) => {
    try {
      const ownerKey = await resolveOwnerKey(ctx, args.ownerKey);
      if (!ownerKey) return [];
      const zones = await ctx.db.query("zones").withIndex("by_position", () => {}).collect();
      return zones.filter((zone) => isOwnedBy(zone, ownerKey));
    } catch (error) {
      console.warn('[wryxhub-api] chat.listZones handler error:', error);
      return [];
    }
  },
});

export const listMessages = query({
  args: {
    ownerKey: v.optional(v.string()),
    zoneId: v.optional(v.string()),
    channelId: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    try {
      const limit = Math.min(args.limit ?? 200, 500);
      const ownerKey = await resolveOwnerKey(ctx, args.ownerKey);
      // Each workspace is private: only rows stamped for this account are shown.
      if (!ownerKey) return [];
      const rows = (await ctx.db.query("chatMessages").collect())
        .filter((row) => isOwnedBy(row, ownerKey))
        .sort((a, b) => a.createdAt - b.createdAt);

      if (args.zoneId && args.channelId) {
        return rows
          .filter(
            (message) =>
              message.zoneId === args.zoneId && message.channelId === args.channelId,
          )
          .slice(-limit);
      }

      if (args.zoneId) {
        return rows.filter((message) => message.zoneId === args.zoneId).slice(-limit);
      }

      return rows.slice(-limit);
    } catch (error) {
      console.warn('[wryxhub-api] chat.listMessages handler error:', error);
      return [];
    }
  },
});

// ============ Shared real-time crews ============

export const listCrews = query({
  args: crewActorFields,
  handler: async (ctx, args) => {
    return await crewBackend.listCrews(ctx, args);
  },
});

export const getCrewDetails = query({
  args: {
    crewExternalId: v.string(),
    ...crewActorFields,
  },
  handler: async (ctx, args) => {
    return await crewBackend.getCrewDetails(ctx, args);
  },
});

export const listCrewInvitations = query({
  args: crewActorFields,
  handler: async (ctx, args) => {
    return await crewBackend.listInvitations(ctx, args);
  },
});

export const listCrewChannelMessages = query({
  args: {
    crewExternalId: v.string(),
    channelId: v.string(),
    ...crewActorFields,
  },
  handler: async (ctx, args) => {
    return await crewBackend.listChannelMessages(ctx, args);
  },
});

export const createCrew = mutation({
  args: {
    ...crewActorFields,
    name: v.string(),
    description: v.string(),
    visibility: v.union(v.literal("public"), v.literal("private")),
    maxMembers: v.number(),
  },
  handler: async (ctx, args) => {
    return await crewBackend.createCrew(ctx, args);
  },
});

export const updateCrewSettings = mutation({
  args: {
    ...crewActorFields,
    crewExternalId: v.string(),
    name: v.optional(v.string()),
    description: v.optional(v.string()),
    visibility: v.optional(v.union(v.literal("public"), v.literal("private"))),
    maxMembers: v.optional(v.number()),
    allowMemberInvites: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    return await crewBackend.updateCrewSettings(ctx, args);
  },
});

export const joinCrew = mutation({
  args: { ...crewActorFields, crewExternalId: v.string() },
  handler: async (ctx, args) => {
    return await crewBackend.joinCrew(ctx, args);
  },
});

export const leaveCrew = mutation({
  args: { ...crewActorFields, crewExternalId: v.string() },
  handler: async (ctx, args) => {
    return await crewBackend.leaveCrew(ctx, args);
  },
});

export const inviteCrewMember = mutation({
  args: {
    ...crewActorFields,
    crewExternalId: v.string(),
    inviteeUserId: v.optional(v.string()),
    identifier: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    return await crewBackend.inviteCrewMember(ctx, args);
  },
});

export const respondCrewInvitation = mutation({
  args: {
    ...crewActorFields,
    invitationId: v.string(),
    action: v.union(v.literal("accept"), v.literal("decline")),
  },
  handler: async (ctx, args) => {
    return await crewBackend.respondCrewInvitation(ctx, args);
  },
});

export const removeCrewMember = mutation({
  args: {
    ...crewActorFields,
    crewExternalId: v.string(),
    userId: v.string(),
  },
  handler: async (ctx, args) => {
    return await crewBackend.removeCrewMember(ctx, args);
  },
});

export const setCrewMemberRole = mutation({
  args: {
    ...crewActorFields,
    crewExternalId: v.string(),
    userId: v.string(),
    role: v.union(v.literal("admin"), v.literal("member")),
  },
  handler: async (ctx, args) => {
    return await crewBackend.setCrewMemberRole(ctx, args);
  },
});

export const transferCrewOwnership = mutation({
  args: {
    ...crewActorFields,
    crewExternalId: v.string(),
    newOwnerUserId: v.string(),
  },
  handler: async (ctx, args) => {
    return await crewBackend.transferCrewOwnership(ctx, args);
  },
});

export const deleteCrew = mutation({
  args: { ...crewActorFields, crewExternalId: v.string() },
  handler: async (ctx, args) => {
    return await crewBackend.deleteCrew(ctx, args);
  },
});

export const createCrewChannel = mutation({
  args: {
    ...crewActorFields,
    crewExternalId: v.string(),
    name: v.string(),
    type: v.union(v.literal("text"), v.literal("voice")),
  },
  handler: async (ctx, args) => {
    return await crewBackend.createCrewChannel(ctx, args);
  },
});

export const sendCrewChannelMessage = mutation({
  args: {
    ...crewActorFields,
    crewExternalId: v.string(),
    channelId: v.string(),
    text: v.string(),
  },
  handler: async (ctx, args) => {
    return await crewBackend.sendCrewChannelMessage(ctx, args);
  },
});

export const heartbeatCrewPresence = mutation({
  args: {
    ...crewActorFields,
    crewExternalIds: v.array(v.string()),
    sessionId: v.string(),
  },
  handler: async (ctx, args) => {
    return await crewBackend.heartbeatCrewPresence(ctx, args);
  },
});

export const leaveCrewPresence = mutation({
  args: {
    ...crewActorFields,
    crewExternalIds: v.array(v.string()),
    sessionId: v.string(),
  },
  handler: async (ctx, args) => {
    return await crewBackend.leaveCrewPresence(ctx, args);
  },
});

// ============ Mutations =================

export const sendMessage = mutation({
  args: {
    ownerKey: v.optional(v.string()),
    zoneId: v.string(),
    channelId: v.string(),
    authorName: v.string(),
    authorAvatar: v.optional(v.string()),
    authorInitials: v.optional(v.string()),
    text: v.string(),
    externalId: v.optional(v.string()),
    attachmentImage: v.optional(v.string()),
    // Client clock label so the message matches the user's timezone.
    timestamp: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const text = args.text.trim();
    if (!text) throw new Error("Message cannot be empty");
    if (text.length > 4000) throw new Error("Message is too long");

    const now = Date.now();
    const externalId = args.externalId ?? `msg-${now}`;
    const ownerKey = await resolveOwnerKey(ctx, args.ownerKey);

    const messageId = await ctx.db.insert("chatMessages", {
      externalId,
      ownerKey,
      zoneId: args.zoneId,
      channelId: args.channelId,
      authorName: args.authorName,
      authorAvatar: args.authorAvatar,
      authorInitials: args.authorInitials,
      text,
      timestamp: args.timestamp ?? formatClock(now),
      reactions: [],
      attachmentImage: args.attachmentImage,
      createdAt: now,
    });

    const zones = await ctx.db
      .query("zones")
      .withIndex("by_external_id", (q) => q.eq("externalId", args.zoneId))
      .collect();
    const zone = zones.find((row) => isOwnedBy(row, ownerKey));
    if (zone) {
      await ctx.db.patch(zone._id, { messageCount: zone.messageCount + 1 });
    }

    return messageId;
  },
});

export const toggleReaction = mutation({
  args: {
    messageExternalId: v.string(),
    reactionId: v.string(),
    ownerKey: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const ownerKey = await resolveOwnerKey(ctx, args.ownerKey);
    if (!ownerKey) return null;
    const messages = await ctx.db
      .query("chatMessages")
      .withIndex("by_external_id", (q) => q.eq("externalId", args.messageExternalId))
      .collect();
    const message = messages.find((row) => isOwnedBy(row, ownerKey));
    if (!message) return null;

    // Only reactions already attached to the message can be toggled; the UI
    // renders a fixed reaction palette per message.
    if (!message.reactions.some((reaction) => reaction.id === args.reactionId)) {
      return null;
    }

    const reactions = message.reactions.map((reaction) =>
      reaction.id === args.reactionId
        ? {
            ...reaction,
            reacted: !reaction.reacted,
            count: reaction.reacted
              ? Math.max(reaction.count - 1, 0)
              : reaction.count + 1,
          }
        : reaction,
    );

    await ctx.db.patch(message._id, { reactions });
    return reactions;
  },
});

export const createZone = mutation({
  args: {
    externalId: v.string(),
    ownerKey: v.optional(v.string()),
    name: v.string(),
    icon: v.string(),
    iconColorClass: v.string(),
    onlineMembers: v.number(),
    messageCount: v.number(),
    description: v.string(),
    shieldOn: v.optional(v.boolean()),
    bitrate: v.optional(v.string()),
    bannerImage: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const ownerKey = await resolveOwnerKey(ctx, args.ownerKey);
    if (!ownerKey) throw new Error("Sign in to create a zone");

    const existing = (
      await ctx.db
        .query("zones")
        .withIndex("by_external_id", (q) => q.eq("externalId", args.externalId))
        .collect()
    ).find((row) => isOwnedBy(row, ownerKey));
    if (existing) return existing._id;

    const total = (await ctx.db.query("zones").collect()).filter((row) =>
      isOwnedBy(row, ownerKey),
    ).length;
    return await ctx.db.insert("zones", {
      ...args,
      ownerKey,
      position: total,
    });
  },
});

export const deleteZone = mutation({
  args: { externalId: v.string(), ownerKey: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const ownerKey = await resolveOwnerKey(ctx, args.ownerKey);
    if (!ownerKey) return 0;

    // Only the caller's messages and zone row go away; another account using the
    // same zone slug keeps its own copy.
    const messages = await ctx.db
      .query("chatMessages")
      .withIndex("by_zone_channel", (q) => q.eq("zoneId", args.externalId))
      .collect();
    const mine = messages.filter((message) => isOwnedBy(message, ownerKey));
    for (const message of mine) {
      await ctx.db.delete(message._id);
    }

    const zones = await ctx.db
      .query("zones")
      .withIndex("by_external_id", (q) => q.eq("externalId", args.externalId))
      .collect();
    for (const zone of zones.filter((row) => isOwnedBy(row, ownerKey))) {
      await ctx.db.delete(zone._id);
    }

    return mine.length;
  },
});

