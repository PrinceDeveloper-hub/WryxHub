import { query, mutation } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { v } from "convex/values";

/**
 * Zone API.
 *
 * Every zone, default or user-created, uses these functions. Zone rows are
 * addressed by slug in the app, and every read or write checks membership:
 * public zones are open to the workspace, private zones need a member row.
 *
 * NOTE: no identity provider is wired up in this app yet. Callers pass their own
 * user key, which matches how the rest of `convex/` works. Move `actorId` to
 * `ctx.auth.getUserIdentity()` before this becomes a security boundary.
 */

const WORKSPACE_ID = "wryxhub";
const MAX_NAME_LENGTH = 40;
const MAX_MESSAGE_LENGTH = 4000;

const roleValidator = v.union(
  v.literal("Owner"),
  v.literal("Admin"),
  v.literal("Member")
);
const visibilityValidator = v.union(v.literal("public"), v.literal("private"));

export function slugifyZoneName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

function requireValidName(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length < 2) throw new Error("Zone name must have at least 2 characters");
  if (trimmed.length > MAX_NAME_LENGTH) {
    throw new Error(`Zone name must have ${MAX_NAME_LENGTH} characters or fewer`);
  }
  return trimmed;
}

async function uniqueSlug(
  ctx: QueryCtx | MutationCtx,
  workspaceId: string,
  name: string
): Promise<string> {
  const base = slugifyZoneName(name) || "zone";
  let candidate = base;
  let suffix = 2;
  for (;;) {
    const clash = await ctx.db
      .query("zones")
      .withIndex("by_workspace_slug", (q) =>
        q.eq("workspaceId", workspaceId).eq("slug", candidate)
      )
      .unique();
    if (!clash) return candidate;
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
}

async function getMembership(
  ctx: QueryCtx | MutationCtx,
  zoneId: Id<"zones">,
  userId: string
) {
  return await ctx.db
    .query("zoneMembers")
    .withIndex("by_zone_user", (q) => q.eq("zoneId", zoneId).eq("userId", userId))
    .unique();
}

async function requireZone(
  ctx: QueryCtx | MutationCtx,
  zoneId: Id<"zones">
): Promise<Doc<"zones">> {
  const zone = await ctx.db.get(zoneId);
  if (!zone) throw new Error("Zone not found");
  return zone;
}

/** Public zones are open; private zones need a member row or the creator. */
async function requireZoneAccess(
  ctx: QueryCtx | MutationCtx,
  zone: Doc<"zones">,
  userId: string
): Promise<void> {
  if (zone.visibility === "public") return;
  if (zone.createdBy === userId) return;
  const membership = await getMembership(ctx, zone._id, userId);
  if (!membership) throw new Error("You do not have access to this zone");
}

/** Owners and admins may edit the zone. Owners may delete it. */
async function requireZoneManager(
  ctx: QueryCtx | MutationCtx,
  zone: Doc<"zones">,
  userId: string
): Promise<void> {
  if (zone.createdBy === userId) return;
  const membership = await getMembership(ctx, zone._id, userId);
  if (!membership || (membership.role !== "Owner" && membership.role !== "Admin")) {
    throw new Error("Insufficient zone permissions");
  }
}

async function requireZoneOwner(
  ctx: QueryCtx | MutationCtx,
  zone: Doc<"zones">,
  userId: string
): Promise<void> {
  if (zone.createdBy === userId) return;
  const membership = await getMembership(ctx, zone._id, userId);
  if (!membership || membership.role !== "Owner") {
    throw new Error("Only the zone owner can do this");
  }
}

// ============ Zone queries =================

export const listZones = query({
  args: {
    userId: v.string(),
    workspaceId: v.optional(v.string()),
    includeArchived: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const workspaceId = args.workspaceId ?? WORKSPACE_ID;
    const all = await ctx.db
      .query("zones")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
      .collect();

    const memberships = await ctx.db
      .query("zoneMembers")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .collect();
    const memberZoneIds = new Set(memberships.map((m) => m.zoneId));

    return all.filter((zone) => {
      if (zone.archivedAt && !args.includeArchived) return false;
      if (zone.visibility === "public") return true;
      return memberZoneIds.has(zone._id) || zone.createdBy === args.userId;
    });
  },
});

export const getZoneBySlug = query({
  args: { slug: v.string(), userId: v.string(), workspaceId: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const workspaceId = args.workspaceId ?? WORKSPACE_ID;
    const zone = await ctx.db
      .query("zones")
      .withIndex("by_workspace_slug", (q) =>
        q.eq("workspaceId", workspaceId).eq("slug", args.slug.trim().toLowerCase())
      )
      .unique();

    if (!zone) throw new Error("Zone not found");
    await requireZoneAccess(ctx, zone, args.userId);
    return zone;
  },
});

export const getZoneMembers = query({
  args: { zoneId: v.id("zones"), userId: v.string() },
  handler: async (ctx, args) => {
    const zone = await requireZone(ctx, args.zoneId);
    await requireZoneAccess(ctx, zone, args.userId);

    const members = await ctx.db
      .query("zoneMembers")
      .withIndex("by_zone", (q) => q.eq("zoneId", args.zoneId))
      .collect();

    return members;
  },
});

export const getZoneMessages = query({
  args: {
    zoneId: v.id("zones"),
    userId: v.string(),
    channelId: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const zone = await requireZone(ctx, args.zoneId);
    await requireZoneAccess(ctx, zone, args.userId);

    const limit = Math.min(Math.max(args.limit ?? 100, 1), 500);
    const channelId = args.channelId;
    const rows = channelId
      ? await ctx.db
          .query("zoneMessages")
          .withIndex("by_zone_channel_created", (q) =>
            q.eq("zoneId", args.zoneId).eq("channelId", channelId)
          )
          .order("desc")
          .take(limit)
      : await ctx.db
          .query("zoneMessages")
          .withIndex("by_zone_created", (q) => q.eq("zoneId", args.zoneId))
          .order("desc")
          .take(limit);

    const live = rows.filter((message) => !message.deletedAt);
    const reactions = await Promise.all(
      live.map((message) =>
        ctx.db
          .query("zoneMessageReactions")
          .withIndex("by_message", (q) => q.eq("messageId", message._id))
          .collect()
      )
    );

    return live.map((message, index) => ({
      ...message,
      reactions: reactions[index],
    }));
  },
});

export const getZoneInvitation = query({
  args: { code: v.string() },
  handler: async (ctx, args) => {
    const invitation = await ctx.db
      .query("zoneInvitations")
      .withIndex("by_code", (q) => q.eq("code", args.code.trim().toUpperCase()))
      .unique();
    if (!invitation) return null;
    if (invitation.expiresAt && invitation.expiresAt < Date.now()) return null;
    if (invitation.maxUses && invitation.uses >= invitation.maxUses) return null;
    return invitation;
  },
});

// ============ Zone mutations =================

export const createZone = mutation({
  args: {
    ownerId: v.string(),
    name: v.string(),
    description: v.optional(v.string()),
    icon: v.optional(v.string()),
    visibility: visibilityValidator,
    workspaceId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const workspaceId = args.workspaceId ?? WORKSPACE_ID;
    const name = requireValidName(args.name);
    const duplicate = await ctx.db
      .query("zones")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
      .filter((q) => q.eq(q.field("name"), name))
      .first();
    if (duplicate) throw new Error(`A zone named "${name}" already exists`);

    const now = Date.now();
    const zoneId = await ctx.db.insert("zones", {
      workspaceId,
      name,
      slug: await uniqueSlug(ctx, workspaceId, name),
      description: args.description?.trim() || `Collaborative space for ${name}.`,
      icon: args.icon || "tag",
      visibility: args.visibility,
      createdBy: args.ownerId,
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.insert("zoneMembers", {
      zoneId,
      userId: args.ownerId,
      role: "Owner",
      joinedAt: now,
    });

    return zoneId;
  },
});

export const updateZone = mutation({
  args: {
    zoneId: v.id("zones"),
    actorId: v.string(),
    name: v.optional(v.string()),
    description: v.optional(v.string()),
    icon: v.optional(v.string()),
    visibility: v.optional(visibilityValidator),
  },
  handler: async (ctx, args) => {
    const zone = await requireZone(ctx, args.zoneId);
    await requireZoneManager(ctx, zone, args.actorId);

    const patch: Partial<Doc<"zones">> = { updatedAt: Date.now() };
    if (args.name !== undefined) {
      const name = requireValidName(args.name);
      const duplicate = await ctx.db
        .query("zones")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", zone.workspaceId))
        .filter((q) => q.eq(q.field("name"), name))
        .first();
      if (duplicate && duplicate._id !== zone._id) {
        throw new Error(`A zone named "${name}" already exists`);
      }
      patch.name = name;
    }
    if (args.description !== undefined) {
      patch.description = args.description.trim();
    }
    if (args.icon !== undefined) patch.icon = args.icon;
    if (args.visibility !== undefined) patch.visibility = args.visibility;

    await ctx.db.patch(args.zoneId, patch);
  },
});

export const archiveZone = mutation({
  args: { zoneId: v.id("zones"), actorId: v.string(), archived: v.boolean() },
  handler: async (ctx, args) => {
    const zone = await requireZone(ctx, args.zoneId);
    await requireZoneManager(ctx, zone, args.actorId);
    await ctx.db.patch(args.zoneId, {
      archivedAt: args.archived ? Date.now() : undefined,
      updatedAt: Date.now(),
    });
  },
});

export const deleteZone = mutation({
  args: { zoneId: v.id("zones"), actorId: v.string() },
  handler: async (ctx, args) => {
    const zone = await requireZone(ctx, args.zoneId);
    await requireZoneOwner(ctx, zone, args.actorId);

    const messages = await ctx.db
      .query("zoneMessages")
      .withIndex("by_zone", (q) => q.eq("zoneId", args.zoneId))
      .collect();
    for (const message of messages) {
      const reactions = await ctx.db
        .query("zoneMessageReactions")
        .withIndex("by_message", (q) => q.eq("messageId", message._id))
        .collect();
      for (const reaction of reactions) await ctx.db.delete(reaction._id);
      await ctx.db.delete(message._id);
    }

    const members = await ctx.db
      .query("zoneMembers")
      .withIndex("by_zone", (q) => q.eq("zoneId", args.zoneId))
      .collect();
    for (const member of members) await ctx.db.delete(member._id);

    const invitations = await ctx.db
      .query("zoneInvitations")
      .withIndex("by_zone", (q) => q.eq("zoneId", args.zoneId))
      .collect();
    for (const invitation of invitations) await ctx.db.delete(invitation._id);

    await ctx.db.delete(args.zoneId);
  },
});

// ============ Membership =================

export const addZoneMember = mutation({
  args: {
    zoneId: v.id("zones"),
    actorId: v.string(),
    userId: v.string(),
    role: v.optional(roleValidator),
  },
  handler: async (ctx, args) => {
    const zone = await requireZone(ctx, args.zoneId);
    await requireZoneManager(ctx, zone, args.actorId);

    const existing = await getMembership(ctx, args.zoneId, args.userId);
    if (existing) throw new Error("User is already a zone member");

    return await ctx.db.insert("zoneMembers", {
      zoneId: args.zoneId,
      userId: args.userId,
      role: args.role ?? "Member",
      joinedAt: Date.now(),
    });
  },
});

export const inviteToZone = mutation({
  args: {
    zoneId: v.id("zones"),
    actorId: v.string(),
    email: v.optional(v.string()),
    role: v.optional(v.union(v.literal("Admin"), v.literal("Member"))),
    maxUses: v.optional(v.number()),
    expiresAt: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const zone = await requireZone(ctx, args.zoneId);
    await requireZoneManager(ctx, zone, args.actorId);

    const bytes = new Uint8Array(6);
    crypto.getRandomValues(bytes);
    const code = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase();

    const invitationId = await ctx.db.insert("zoneInvitations", {
      zoneId: args.zoneId,
      email: args.email?.trim().toLowerCase(),
      code,
      role: args.role ?? "Member",
      invitedBy: args.actorId,
      maxUses: args.maxUses ?? 1,
      uses: 0,
      expiresAt: args.expiresAt,
      createdAt: Date.now(),
    });

    return { invitationId, code };
  },
});

export const joinZone = mutation({
  args: { code: v.string(), userId: v.string() },
  handler: async (ctx, args) => {
    const invitation = await ctx.db
      .query("zoneInvitations")
      .withIndex("by_code", (q) => q.eq("code", args.code.trim().toUpperCase()))
      .unique();
    if (!invitation) throw new Error("Invalid invitation code");
    if (invitation.expiresAt && invitation.expiresAt < Date.now()) {
      throw new Error("Invitation expired");
    }
    if (invitation.maxUses && invitation.uses >= invitation.maxUses) {
      throw new Error("Invitation used up");
    }

    const existing = await getMembership(ctx, invitation.zoneId, args.userId);
    if (existing) return invitation.zoneId;

    await ctx.db.insert("zoneMembers", {
      zoneId: invitation.zoneId,
      userId: args.userId,
      role: invitation.role,
      joinedAt: Date.now(),
    });
    await ctx.db.patch(invitation._id, { uses: invitation.uses + 1 });
    return invitation.zoneId;
  },
});

export const removeZoneMember = mutation({
  args: { zoneId: v.id("zones"), actorId: v.string(), memberId: v.id("zoneMembers") },
  handler: async (ctx, args) => {
    const zone = await requireZone(ctx, args.zoneId);
    await requireZoneManager(ctx, zone, args.actorId);

    const member = await ctx.db.get(args.memberId);
    if (!member || member.zoneId !== args.zoneId) throw new Error("Member not found");
    if (member.role === "Owner") throw new Error("The zone owner cannot be removed");

    await ctx.db.delete(args.memberId);
  },
});

export const updateZoneMemberRole = mutation({
  args: {
    zoneId: v.id("zones"),
    actorId: v.string(),
    memberId: v.id("zoneMembers"),
    role: v.union(v.literal("Admin"), v.literal("Member")),
  },
  handler: async (ctx, args) => {
    const zone = await requireZone(ctx, args.zoneId);
    await requireZoneOwner(ctx, zone, args.actorId);

    const member = await ctx.db.get(args.memberId);
    if (!member || member.zoneId !== args.zoneId) throw new Error("Member not found");
    if (member.role === "Owner") throw new Error("Transfer ownership before changing the owner role");

    await ctx.db.patch(args.memberId, { role: args.role });
  },
});

// ============ Conversation =================

export const sendZoneMessage = mutation({
  args: {
    zoneId: v.id("zones"),
    userId: v.string(),
    content: v.string(),
    channelId: v.optional(v.string()),
    replyTo: v.optional(v.id("zoneMessages")),
  },
  handler: async (ctx, args) => {
    const zone = await requireZone(ctx, args.zoneId);
    await requireZoneAccess(ctx, zone, args.userId);

    const content = args.content.trim();
    if (!content) throw new Error("Message cannot be empty");
    if (content.length > MAX_MESSAGE_LENGTH) throw new Error("Message is too long");

    if (args.replyTo) {
      const parent = await ctx.db.get(args.replyTo);
      if (!parent || parent.zoneId !== args.zoneId) {
        throw new Error("Reply target is in another zone");
      }
    }

    return await ctx.db.insert("zoneMessages", {
      zoneId: args.zoneId,
      channelId: args.channelId || "general",
      authorId: args.userId,
      content,
      replyTo: args.replyTo,
      createdAt: Date.now(),
    });
  },
});

export const editZoneMessage = mutation({
  args: { messageId: v.id("zoneMessages"), userId: v.string(), content: v.string() },
  handler: async (ctx, args) => {
    const message = await ctx.db.get(args.messageId);
    if (!message || message.deletedAt) throw new Error("Message not found");
    if (message.authorId !== args.userId) throw new Error("You can only edit your own messages");

    const content = args.content.trim();
    if (!content) throw new Error("Message cannot be empty");
    if (content.length > MAX_MESSAGE_LENGTH) throw new Error("Message is too long");

    await ctx.db.patch(args.messageId, { content, editedAt: Date.now() });
  },
});

export const deleteZoneMessage = mutation({
  args: { messageId: v.id("zoneMessages"), userId: v.string() },
  handler: async (ctx, args) => {
    const message = await ctx.db.get(args.messageId);
    if (!message || message.deletedAt) throw new Error("Message not found");

    if (message.authorId !== args.userId) {
      const zone = await requireZone(ctx, message.zoneId);
      await requireZoneManager(ctx, zone, args.userId);
    }

    await ctx.db.patch(args.messageId, {
      content: "",
      deletedAt: Date.now(),
    });
  },
});

export const addZoneReaction = mutation({
  args: { messageId: v.id("zoneMessages"), userId: v.string(), emoji: v.string() },
  handler: async (ctx, args) => {
    const message = await ctx.db.get(args.messageId);
    if (!message || message.deletedAt) throw new Error("Message not found");

    const zone = await requireZone(ctx, message.zoneId);
    await requireZoneAccess(ctx, zone, args.userId);

    const emoji = args.emoji.trim();
    if (!emoji) throw new Error("Reaction cannot be empty");

    const existing = await ctx.db
      .query("zoneMessageReactions")
      .withIndex("by_message_user_emoji", (q) =>
        q.eq("messageId", args.messageId).eq("userId", args.userId).eq("emoji", emoji)
      )
      .unique();
    if (existing) return existing._id;

    return await ctx.db.insert("zoneMessageReactions", {
      messageId: args.messageId,
      userId: args.userId,
      emoji,
      createdAt: Date.now(),
    });
  },
});

export const removeZoneReaction = mutation({
  args: { messageId: v.id("zoneMessages"), userId: v.string(), emoji: v.string() },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("zoneMessageReactions")
      .withIndex("by_message_user_emoji", (q) =>
        q
          .eq("messageId", args.messageId)
          .eq("userId", args.userId)
          .eq("emoji", args.emoji.trim())
      )
      .unique();
    if (existing) await ctx.db.delete(existing._id);
  },
});
