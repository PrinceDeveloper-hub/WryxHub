import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

export const createDemoUser = mutation({
  args: { email: v.string(), name: v.string() },
  handler: async (ctx, args) => {
    // Try to find existing user by email
    const existing = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", args.email))
      .unique();
    
    if (existing) return existing._id;
    
    // Create new user
    return await ctx.db.insert("users", {
      email: args.email,
      name: args.name,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
  },
});

export const storeFileMetadata = mutation({
  args: {
    userId: v.id("users"),
    key: v.string(),
    fileName: v.string(),
    contentType: v.string(),
    size: v.number(),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("filebaseFiles", {
      userId: args.userId,
      key: args.key,
      fileName: args.fileName,
      contentType: args.contentType,
      size: args.size,
      createdAt: Date.now(),
    });
  },
});

export const getUserFiles = query({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("filebaseFiles")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .order("desc")
      .collect();
  },
});

export const deleteFileMetadata = mutation({
  args: { id: v.id("filebaseFiles") },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.id);
  },
});