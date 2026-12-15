import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { isOwnedBy, resolveOwnerKey } from "./lib/ownerKey";

// Zone channels (Dashboard, Crew lobby, Dev zone) and discoverable crews.
// Shapes match ChatMessage / ZoneItem / DiscoverCrew in src/types.ts.

const reactionValidator = v.object({
  id: v.string(),
  icon: v.string(),
  iconColorClass: v.string(),
  count: v.number(),
  reacted: v.boolean(),
});

const zoneValidator = v.object({
  externalId: v.string(),
  name: v.string(),
  icon: v.string(),
  iconColorClass: v.string(),
  onlineMembers: v.number(),
  messageCount: v.number(),
  description: v.string(),
  shieldOn: v.optional(v.boolean()),
  bitrate: v.optional(v.string()),
  bannerImage: v.optional(v.string()),
});

const seedMessageValidator = v.object({
  externalId: v.string(),
  zoneId: v.string(),
  channelId: v.string(),
  authorName: v.string(),
  authorAvatar: v.optional(v.string()),
  authorInitials: v.optional(v.string()),
  authorRingClass: v.optional(v.string()),
  isApp: v.optional(v.boolean()),
  appIcon: v.optional(v.string()),
  text: v.string(),
  inlineIcon: v.optional(v.string()),
  inlineIconColorClass: v.optional(v.string()),
  inlineSuffix: v.optional(v.string()),
  timestamp: v.string(),
  reactions: v.array(reactionValidator),
  meetingCard: v.optional(
    v.object({
      title: v.string(),
      schedule: v.string(),
      description: v.string(),
      attending: v.number(),
    }),
  ),
  attachmentImage: v.optional(v.string()),
});

const crewValidator = v.object({
  externalId: v.string(),
  name: v.string(),
  category: v.union(
    v.literal("esports"),
    v.literal("rpg"),
    v.literal("indie"),
  ),
  members: v.number(),
  online: v.number(),
  image: v.string(),
  joined: v.boolean(),
  description: v.optional(v.string()),
  featured: v.optional(v.boolean()),
});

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
    const ownerKey = await resolveOwnerKey(ctx, args.ownerKey);
    if (!ownerKey) return [];
    const zones = await ctx.db.query("zones").withIndex("by_position").collect();
    return zones.filter((zone) => isOwnedBy(zone, ownerKey));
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
  },
});

export const listCrews = query({
  args: { ownerKey: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const ownerKey = await resolveOwnerKey(ctx, args.ownerKey);
    if (!ownerKey) return [];
    return (await ctx.db.query("crews").collect()).filter((crew) =>
      isOwnedBy(crew, ownerKey),
    );
  },
});

export const listCrewMembers = query({
  args: { crewExternalId: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("crewMembers")
      .withIndex("by_crew", (q) =>
        q.eq("crewExternalId", args.crewExternalId),
      )
      .collect();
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

export const toggleCrewJoin = mutation({
  args: { crewExternalId: v.string(), ownerKey: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const ownerKey = await resolveOwnerKey(ctx, args.ownerKey);
    if (!ownerKey) return null;
    const crews = await ctx.db
      .query("crews")
      .withIndex("by_external_id", (q) =>
        q.eq("externalId", args.crewExternalId),
      )
      .collect();
    const crew = crews.find((row) => isOwnedBy(row, ownerKey));
    if (!crew) return null;

    const joined = !crew.joined;
    await ctx.db.patch(crew._id, {
      joined,
      members: Math.max(crew.members + (joined ? 1 : -1), 0),
    });
    return joined;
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

/**
 * Demo bootstrap: the UI supplies its seed data on first load, so zones,
 * channels and crew chats work against Convex without duplicating content.
 * Seeded rows belong to the calling account and only insert when that account
 * has none, so two accounts never share a seeded history.
 */
export const seed = mutation({
  args: {
    ownerKey: v.optional(v.string()),
    zones: v.array(zoneValidator),
    messages: v.array(seedMessageValidator),
    crews: v.array(crewValidator),
  },
  handler: async (ctx, args) => {
    const ownerKey = await resolveOwnerKey(ctx, args.ownerKey);
    if (!ownerKey) return { insertedZones: 0, insertedMessages: 0, insertedCrews: 0 };

    const existingZones = (await ctx.db.query("zones").collect()).filter((row) =>
      isOwnedBy(row, ownerKey),
    );
    const existingMessages = (await ctx.db.query("chatMessages").collect()).filter(
      (row) => isOwnedBy(row, ownerKey),
    );
    if (existingZones.length > 0 || existingMessages.length > 0) {
      return { insertedZones: 0, insertedMessages: 0, insertedCrews: 0 };
    }

    const now = Date.now();

    for (let index = 0; index < args.zones.length; index += 1) {
      const zone = args.zones[index];
      await ctx.db.insert("zones", {
        externalId: zone.externalId,
        ownerKey,
        name: zone.name,
        icon: zone.icon,
        iconColorClass: zone.iconColorClass,
        onlineMembers: zone.onlineMembers,
        messageCount: zone.messageCount,
        description: zone.description,
        shieldOn: zone.shieldOn,
        bitrate: zone.bitrate,
        bannerImage: zone.bannerImage,
        position: index,
      });
    }

    for (let index = 0; index < args.messages.length; index += 1) {
      const message = args.messages[index];
      await ctx.db.insert("chatMessages", {
        externalId: message.externalId,
        ownerKey,
        zoneId: message.zoneId,
        channelId: message.channelId,
        authorName: message.authorName,
        authorAvatar: message.authorAvatar,
        authorInitials: message.authorInitials,
        authorRingClass: message.authorRingClass,
        isApp: message.isApp,
        appIcon: message.appIcon,
        text: message.text,
        inlineIcon: message.inlineIcon,
        inlineIconColorClass: message.inlineIconColorClass,
        inlineSuffix: message.inlineSuffix,
        timestamp: message.timestamp,
        reactions: message.reactions,
        meetingCard: message.meetingCard,
        attachmentImage: message.attachmentImage,
        createdAt: now - (args.messages.length - index) * 60_000,
      });
    }

    const existingCrews = (await ctx.db.query("crews").collect()).filter((row) =>
      isOwnedBy(row, ownerKey),
    );
    let insertedCrews = 0;
    if (existingCrews.length === 0) {
      for (const crew of args.crews) {
        await ctx.db.insert("crews", {
          externalId: crew.externalId,
          ownerKey,
          name: crew.name,
          category: crew.category,
          members: crew.members,
          online: crew.online,
          image: crew.image,
          joined: crew.joined,
          description: crew.description,
          featured: crew.featured,
        });
        insertedCrews += 1;
      }
    }

    return {
      insertedZones: args.zones.length,
      insertedMessages: args.messages.length,
      insertedCrews,
    };
  },
});
