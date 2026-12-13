import { query, mutation } from "./_generated/server";
import { v } from "convex/values";

// ============ Queries =================

export const getChannelMessages = query({
  args: {
    channelId: v.id("channels"),
    limit: v.optional(v.number()),
    before: v.optional(v.number()),
    after: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    let q = ctx.db
      .query("messages")
      .withIndex("by_channel_created", (q) => q.eq("channelId", args.channelId))
      .order("desc");

    if (args.before) {
      q = q.filter((q) => q.lt(q.field("createdAt"), args.before!));
    }
    if (args.after) {
      q = q.filter((q) => q.gt(q.field("createdAt"), args.after!));
    }

    const messages = await q.take(args.limit ?? 50);
    return messages.reverse(); // Oldest first for display
  },
});

export const getMessageReactions = query({
  args: { messageId: v.id("messages") },
  handler: async (ctx, args) => {
    const reactions = await ctx.db
      .query("messageReactions")
      .withIndex("by_message", (q) => q.eq("messageId", args.messageId))
      .collect();

    // Group by emoji
    const grouped = reactions.reduce((acc, r) => {
      if (!acc[r.emoji]) acc[r.emoji] = { emoji: r.emoji, count: 0, users: [], hasCurrentUser: false };
      acc[r.emoji].count++;
      acc[r.emoji].users.push(r.userId);
      return acc;
    }, {} as Record<string, { emoji: string; count: number; users: string[]; hasCurrentUser: boolean }>);

    return Object.values(grouped);
  },
});

export const searchMessages = query({
  args: {
    channelId: v.optional(v.id("channels")),
    workspaceId: v.optional(v.id("workspaces")),
    query: v.string(),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    // Simple implementation - scans messages and filters in JS
    // For production, use Convex Search component (@convex-dev/search)
    let channels: any[] = [];
    
    if (args.channelId) {
      const channel = await ctx.db.get(args.channelId);
      if (channel) channels = [channel];
    } else if (args.workspaceId) {
      channels = await ctx.db
        .query("channels")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId!))
        .collect();
    }

    const results = [];
    for (const channel of channels) {
      const messages = await ctx.db
        .query("messages")
        .withIndex("by_channel", (q) => q.eq("channelId", channel._id))
        .take(args.limit ?? 50);
      // Filter in JS
      const filtered = messages.filter((m) => m.content.toLowerCase().includes(args.query.toLowerCase()));
      results.push(...filtered.map((m) => ({ ...m, channel })));
    }

    return results.sort((a, b) => b.createdAt - a.createdAt).slice(0, args.limit ?? 20);
  },
});

// ============ Mutations =================

export const sendMessage = mutation({
  args: {
    channelId: v.id("channels"),
    userId: v.id("users"),
    content: v.string(),
    replyTo: v.optional(v.id("messages")),
    attachments: v.optional(v.array(v.object({
      url: v.string(),
      name: v.string(),
      type: v.string(),
      size: v.number(),
    }))),
  },
  handler: async (ctx, args) => {
    const messageId = await ctx.db.insert("messages", {
      channelId: args.channelId,
      userId: args.userId,
      content: args.content,
      type: args.replyTo ? "reply" : "default",
      replyTo: args.replyTo,
      attachments: args.attachments ?? [],
      createdAt: Date.now(),
    });

    // Update channel updatedAt
    await ctx.db.patch(args.channelId, { updatedAt: Date.now() });

    return messageId;
  },
});

export const editMessage = mutation({
  args: { messageId: v.id("messages"), userId: v.id("users"), content: v.string() },
  handler: async (ctx, args) => {
    const message = await ctx.db.get(args.messageId);
    if (!message || message.userId !== args.userId) throw new Error("Not authorized");

    await ctx.db.patch(args.messageId, {
      content: args.content,
      editedAt: Date.now(),
    });
  },
});

export const deleteMessage = mutation({
  args: { messageId: v.id("messages"), userId: v.id("users") },
  handler: async (ctx, args) => {
    const message = await ctx.db.get(args.messageId);
    if (!message || message.userId !== args.userId) throw new Error("Not authorized");

    await ctx.db.patch(args.messageId, {
      deletedAt: Date.now(),
      content: "",
    });
  },
});

export const addReaction = mutation({
  args: { messageId: v.id("messages"), userId: v.id("users"), emoji: v.string() },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("messageReactions")
      .withIndex("by_message_user_emoji", (q) =>
        q.eq("messageId", args.messageId).eq("userId", args.userId).eq("emoji", args.emoji)
      )
      .unique();

    if (!existing) {
      await ctx.db.insert("messageReactions", {
        messageId: args.messageId,
        userId: args.userId,
        emoji: args.emoji,
        createdAt: Date.now(),
      });
    }
  },
});

export const removeReaction = mutation({
  args: { messageId: v.id("messages"), userId: v.id("users"), emoji: v.string() },
  handler: async (ctx, args) => {
    const reaction = await ctx.db
      .query("messageReactions")
      .withIndex("by_message_user_emoji", (q) =>
        q.eq("messageId", args.messageId).eq("userId", args.userId).eq("emoji", args.emoji)
      )
      .unique();

    if (reaction) await ctx.db.delete(reaction._id);
  },
});

export const pinMessage = mutation({
  args: { messageId: v.id("channels"), channelId: v.id("channels"), userId: v.id("users") },
  handler: async (_ctx, _args) => {
    // Implementation would need a pinnedMessages table or field on channel
    // For now, just a placeholder
    return true;
  },
});