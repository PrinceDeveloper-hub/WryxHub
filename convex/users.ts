import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

/**
 * Creates or updates a user from Clerk data.
 * Called after successful Clerk sign-up or sign-in.
 */
export const syncClerkUser = mutation({
  args: {
    clerkId: v.string(),
    email: v.string(),
    name: v.string(),
    image: v.optional(v.string()),
    role: v.optional(v.union(v.literal("admin"), v.literal("user"))),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (q) => q.eq("clerkId", args.clerkId))
      .unique();

    const now = Date.now();

    if (existing) {
      // Update existing user
      await ctx.db.patch(existing._id, {
        email: args.email,
        name: args.name,
        image: args.image,
        updatedAt: now,
        ...(args.role ? { role: args.role } : {}),
      });
      return { userId: existing._id, created: false };
    } else {
      // Check if user exists by email (migration from old system)
      const byEmail = await ctx.db
        .query("users")
        .withIndex("by_email", (q) => q.eq("email", args.email))
        .unique();

      if (byEmail) {
        await ctx.db.patch(byEmail._id, {
          clerkId: args.clerkId,
          name: args.name,
          image: args.image,
          updatedAt: now,
          ...(args.role ? { role: args.role } : {}),
        });
        return { userId: byEmail._id, created: false };
      }

      // Create new user
      const userId = await ctx.db.insert("users", {
        clerkId: args.clerkId,
        email: args.email,
        name: args.name,
        image: args.image,
        createdAt: now,
        updatedAt: now,
      });
      return { userId, created: true };
    }
  },
});

/**
 * Gets a user by Clerk ID.
 */
export const getUserByClerkId = query({
  args: { clerkId: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (q) => q.eq("clerkId", args.clerkId))
      .unique();
  },
});

/**
 * Gets a user by email.
 */
export const getUserByEmail = query({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", args.email))
      .unique();
  },
});

/**
 * Gets the current user from Clerk token.
 */
export const getCurrentUser = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;

    const clerkId = identity.subject;
    return await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (q) => q.eq("clerkId", clerkId))
      .unique();
  },
});