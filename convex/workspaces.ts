import { query, mutation } from "./_generated/server";
import { v } from "convex/values";

// This module runs in the default Convex runtime, where the Node "crypto" module
// is not available. Use the Web Crypto API instead.
const generateInviteCode = () => {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
};

// ============ Queries =================

export const getUserWorkspaces = query({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    const memberships = await ctx.db
      .query("workspaceMembers")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .collect();

    const workspaceIds = memberships.map((m) => m.workspaceId);
    const workspaces = await Promise.all(
      workspaceIds.map((id) => ctx.db.get(id))
    );

    return memberships.map((m) => ({
      ...m,
      workspace: workspaces.find((w) => w?._id === m.workspaceId),
    })).filter((m) => m.workspace);
  },
});

export const getWorkspace = query({
  args: { workspaceId: v.id("workspaces") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.workspaceId);
  },
});

export const getWorkspaceBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("workspaces")
      .withIndex("by_slug", (q) => q.eq("slug", args.slug))
      .unique();
  },
});

export const getWorkspaceMembers = query({
  args: { workspaceId: v.id("workspaces") },
  handler: async (ctx, args) => {
    const members = await ctx.db
      .query("workspaceMembers")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
      .collect();

    const userIds = members.map((m) => m.userId);
    const users = await Promise.all(userIds.map((id) => ctx.db.get(id)));

    return members.map((m) => ({
      ...m,
      user: users.find((u) => u?._id === m.userId),
    })).filter((m) => m.user);
  },
});

export const getWorkspaceChannels = query({
  args: { workspaceId: v.id("workspaces") },
  handler: async (ctx, args) => {
    const channels = await ctx.db
      .query("channels")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
      .collect();

    const categories = await ctx.db
      .query("channelCategories")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
      .collect();

    return { channels, categories };
  },
});

export const getPublicWorkspaces = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("workspaces")
      .filter((q) => q.eq(q.field("isPublic"), true))
      .take(args.limit ?? 20);
  },
});

export const getWorkspaceInvitation = query({
  args: { code: v.string() },
  handler: async (ctx, args) => {
    const invitation = await ctx.db
      .query("workspaceInvitations")
      .withIndex("by_code", (q) => q.eq("code", args.code))
      .unique();

    if (!invitation) return null;
    if (invitation.expiresAt && invitation.expiresAt < Date.now()) return null;
    if (invitation.maxUses && invitation.uses >= invitation.maxUses) return null;

    const workspace = await ctx.db.get(invitation.workspaceId);
    return { ...invitation, workspace };
  },
});

// ============ Mutations =================

export const createWorkspace = mutation({
  args: {
    name: v.string(),
    slug: v.string(),
    description: v.optional(v.string()),
    image: v.optional(v.string()),
    isPublic: v.boolean(),
    requireApproval: v.boolean(),
    ownerId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const workspaceId = await ctx.db.insert("workspaces", {
      name: args.name.trim(),
      slug: args.slug.toLowerCase().trim(),
      description: args.description?.trim(),
      image: args.image,
      ownerId: args.ownerId,
      isPublic: args.isPublic,
      requireApproval: args.requireApproval,
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.insert("workspaceMembers", {
      workspaceId,
      userId: args.ownerId,
      role: "Owner",
      status: "Active",
      joinedAt: now,
      notificationPrefs: { allMessages: true, mentionsOnly: false, none: false },
    });

    // Create default categories and channels
    const generalCategoryId = await ctx.db.insert("channelCategories", {
      workspaceId,
      name: "GENERAL",
      position: 0,
      createdAt: now,
    });

    await ctx.db.insert("channels", {
      workspaceId,
      categoryId: generalCategoryId,
      name: "general",
      description: "General discussion",
      type: "text",
      position: 0,
      isPrivate: false,
      createdBy: args.ownerId,
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.insert("channels", {
      workspaceId,
      categoryId: generalCategoryId,
      name: "random",
      description: "Non-work banter",
      type: "text",
      position: 1,
      isPrivate: false,
      createdBy: args.ownerId,
      createdAt: now,
      updatedAt: now,
    });

    const voiceCategoryId = await ctx.db.insert("channelCategories", {
      workspaceId,
      name: "VOICE CHANNELS",
      position: 1,
      createdAt: now,
    });

    await ctx.db.insert("channels", {
      workspaceId,
      categoryId: voiceCategoryId,
      name: "General Voice",
      type: "voice",
      position: 0,
      isPrivate: false,
      createdBy: args.ownerId,
      createdAt: now,
      updatedAt: now,
    });

    return workspaceId;
  },
});

export const updateWorkspace = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    name: v.optional(v.string()),
    description: v.optional(v.string()),
    image: v.optional(v.string()),
    isPublic: v.optional(v.boolean()),
    requireApproval: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { workspaceId, ...patch } = args;
    await ctx.db.patch(workspaceId, {
      ...patch,
      updatedAt: Date.now(),
    });
  },
});

export const deleteWorkspace = mutation({
  args: { workspaceId: v.id("workspaces") },
  handler: async (ctx, args) => {
    // Delete all related data
    const channels = await ctx.db
      .query("channels")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
      .collect();
    for (const c of channels) await ctx.db.delete(c._id);

    const categories = await ctx.db
      .query("channelCategories")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
      .collect();
    for (const c of categories) await ctx.db.delete(c._id);

    const members = await ctx.db
      .query("workspaceMembers")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
      .collect();
    for (const m of members) await ctx.db.delete(m._id);

    const invitations = await ctx.db
      .query("workspaceInvitations")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
      .collect();
    for (const i of invitations) await ctx.db.delete(i._id);

    await ctx.db.delete(args.workspaceId);
  },
});

export const inviteToWorkspace = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    email: v.optional(v.string()),
    role: v.union(v.literal("Admin"), v.literal("Member"), v.literal("Guest")),
    invitedBy: v.id("users"),
    maxUses: v.optional(v.number()),
    expiresAt: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const code = generateInviteCode();
    const invitationId = await ctx.db.insert("workspaceInvitations", {
      workspaceId: args.workspaceId,
      email: args.email?.toLowerCase().trim(),
      code,
      role: args.role,
      invitedBy: args.invitedBy,
      maxUses: args.maxUses ?? 1,
      uses: 0,
      expiresAt: args.expiresAt,
      createdAt: Date.now(),
    });
    return { invitationId, code };
  },
});

export const joinWorkspace = mutation({
  args: { code: v.string(), userId: v.id("users") },
  handler: async (ctx, args) => {
    const invitation = await ctx.db
      .query("workspaceInvitations")
      .withIndex("by_code", (q) => q.eq("code", args.code))
      .unique();

    if (!invitation) throw new Error("Invalid invitation code");
    if (invitation.expiresAt && invitation.expiresAt < Date.now()) throw new Error("Invitation expired");
    if (invitation.maxUses && invitation.uses >= invitation.maxUses) throw new Error("Invitation used up");

    // Check if already a member
    const existing = await ctx.db
      .query("workspaceMembers")
      .withIndex("by_workspace_user", (q) =>
        q.eq("workspaceId", invitation.workspaceId).eq("userId", args.userId)
      )
      .unique();

    if (existing) throw new Error("Already a member");

    await ctx.db.insert("workspaceMembers", {
      workspaceId: invitation.workspaceId,
      userId: args.userId,
      role: invitation.role,
      status: invitation.workspaceId ? "Active" : "Invited", // Will check requireApproval
      joinedAt: Date.now(),
      notificationPrefs: { allMessages: true, mentionsOnly: false, none: false },
    });

    await ctx.db.patch(invitation._id, { uses: invitation.uses + 1 });

    return invitation.workspaceId;
  },
});

export const leaveWorkspace = mutation({
  args: { workspaceId: v.id("workspaces"), userId: v.id("users") },
  handler: async (ctx, args) => {
    const membership = await ctx.db
      .query("workspaceMembers")
      .withIndex("by_workspace_user", (q) =>
        q.eq("workspaceId", args.workspaceId).eq("userId", args.userId)
      )
      .unique();

    if (!membership) return;
    if (membership.role === "Owner") throw new Error("Owner cannot leave, transfer ownership first");

    await ctx.db.delete(membership._id);
  },
});

export const removeWorkspaceMember = mutation({
  args: { workspaceId: v.id("workspaces"), memberId: v.id("workspaceMembers"), actorId: v.id("users") },
  handler: async (ctx, args) => {
    const membership = await ctx.db.get(args.memberId);
    if (!membership) return;

    const actorMembership = await ctx.db
      .query("workspaceMembers")
      .withIndex("by_workspace_user", (q) =>
        q.eq("workspaceId", args.workspaceId).eq("userId", args.actorId)
      )
      .unique();

    if (!actorMembership || (actorMembership.role !== "Owner" && actorMembership.role !== "Admin")) {
      throw new Error("Insufficient permissions");
    }

    if (membership.role === "Owner") throw new Error("Cannot remove owner");

    await ctx.db.delete(args.memberId);
  },
});

export const updateMemberRole = mutation({
  args: { workspaceId: v.id("workspaces"), memberId: v.id("workspaceMembers"), role: v.union(v.literal("Admin"), v.literal("Member"), v.literal("Guest")), actorId: v.id("users") },
  handler: async (ctx, args) => {
    const membership = await ctx.db.get(args.memberId);
    if (!membership) return;

    const actorMembership = await ctx.db
      .query("workspaceMembers")
      .withIndex("by_workspace_user", (q) =>
        q.eq("workspaceId", args.workspaceId).eq("userId", args.actorId)
      )
      .unique();

    if (!actorMembership || actorMembership.role !== "Owner") {
      throw new Error("Only owner can change roles");
    }

    if (membership.role === "Owner") throw new Error("Cannot change owner role");

    await ctx.db.patch(args.memberId, { role: args.role });
  },
});

export const createChannelCategory = mutation({
  args: { workspaceId: v.id("workspaces"), name: v.string(), position: v.number(), createdBy: v.id("users") },
  handler: async (ctx, args) => {
    return await ctx.db.insert("channelCategories", {
      workspaceId: args.workspaceId,
      name: args.name.toUpperCase().trim(),
      position: args.position,
      createdAt: Date.now(),
    });
  },
});

export const updateChannelCategory = mutation({
  args: { categoryId: v.id("channelCategories"), name: v.optional(v.string()), position: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const { categoryId, ...patch } = args;
    if (patch.name) patch.name = patch.name.toUpperCase().trim();
    await ctx.db.patch(categoryId, patch);
  },
});

export const deleteChannelCategory = mutation({
  args: { categoryId: v.id("channelCategories") },
  handler: async (ctx, args) => {
    // Move channels to no category
    const channels = await ctx.db
      .query("channels")
      .withIndex("by_category", (q) => q.eq("categoryId", args.categoryId))
      .collect();
    for (const c of channels) {
      await ctx.db.patch(c._id, { categoryId: undefined });
    }
    await ctx.db.delete(args.categoryId);
  },
});

export const createChannel = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    name: v.string(),
    description: v.optional(v.string()),
    type: v.union(v.literal("text"), v.literal("voice"), v.literal("announcement"), v.literal("forum")),
    categoryId: v.optional(v.id("channelCategories")),
    position: v.number(),
    isPrivate: v.boolean(),
    createdBy: v.id("users"),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("channels", {
      workspaceId: args.workspaceId,
      name: args.name.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-"),
      description: args.description?.trim(),
      type: args.type,
      categoryId: args.categoryId,
      position: args.position,
      isPrivate: args.isPrivate,
      createdBy: args.createdBy,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
  },
});

export const updateChannel = mutation({
  args: {
    channelId: v.id("channels"),
    name: v.optional(v.string()),
    description: v.optional(v.string()),
    type: v.optional(v.union(v.literal("text"), v.literal("voice"), v.literal("announcement"), v.literal("forum"))),
    categoryId: v.optional(v.id("channelCategories")),
    position: v.optional(v.number()),
    isPrivate: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { channelId, ...patch } = args;
    if (patch.name) patch.name = patch.name.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-");
    await ctx.db.patch(channelId, { ...patch, updatedAt: Date.now() });
  },
});

export const deleteChannel = mutation({
  args: { channelId: v.id("channels") },
  handler: async (ctx, args) => {
    // Delete messages
    const messages = await ctx.db
      .query("messages")
      .withIndex("by_channel", (q) => q.eq("channelId", args.channelId))
      .collect();
    for (const m of messages) await ctx.db.delete(m._id);

    await ctx.db.delete(args.channelId);
  },
});