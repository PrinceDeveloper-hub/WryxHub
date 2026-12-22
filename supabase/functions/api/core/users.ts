import { mutation, query } from "../../_shared/stub.ts";
import { v } from "../../_shared/stub.ts";
import type { Doc, Id } from "../../_shared/stub.ts";
import { ensureDefaultCrewForUser } from "./lib/crews.ts";
import {
  assertUsernameAvailable,
  cleanUsernameInput,
  ensureActorUser,
  findActorUser,
  findUserByUsernameLower,
  initialsFor,
  isValidUsername,
  normalizeEmail,
  presenceOf,
  usernameLowerInput,
  type ActorInput,
} from "./lib/userHelpers.ts";

const statusValidator = v.union(
  v.literal("online"),
  v.literal("idle"),
  v.literal("dnd"),
  v.literal("offline"),
);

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

async function findExistingForActor(
  ctx: { db: { query: any } },
  email?: string,
  ownerKey?: string,
): Promise<Doc<"users"> | null> {
  const normalized = normalizeEmail(email);
  if (normalized) {
    const byNormalized = await ctx.db
      .query("users")
      .withIndex("by_email_normalized", (q: any) => q.eq("emailNormalized", normalized))
      .unique();
    if (byNormalized) return byNormalized as Doc<"users">;
  }
  if (ownerKey) {
    const byOwner = await ctx.db
      .query("users")
      .withIndex("by_owner_key", (q: any) => q.eq("ownerKey", ownerKey))
      .first();
    if (byOwner) return byOwner as Doc<"users">;
  }
  return null;
}

/**
 * Creates or updates a user from Clerk data. A username is only stored when
 * supplied and valid; new identities without one are prompted in the app.
 */
export const syncClerkUser = mutation({
  args: {
    clerkId: v.string(),
    email: v.string(),
    name: v.string(),
    image: v.optional(v.string()),
    username: v.optional(v.string()),
    role: v.optional(v.union(v.literal("admin"), v.literal("user"))),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const emailNormalized = normalizeEmail(args.email);

    let existing = await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (q) => q.eq("clerkId", args.clerkId))
      .unique();
    if (!existing) {
      existing = await ctx.db
        .query("users")
        .withIndex("by_auth_id", (q) => q.eq("authId", args.clerkId))
        .unique();
    }
    if (!existing && emailNormalized) {
      existing = await ctx.db
        .query("users")
        .withIndex("by_email_normalized", (q) => q.eq("emailNormalized", emailNormalized))
        .unique();
    }

    let username: string | undefined;
    let usernameLower: string | undefined;
    if (args.username && args.username.trim()) {
      usernameLower = await assertUsernameAvailable(ctx, args.username, existing?._id);
      username = cleanUsernameInput(args.username);
    }

    if (existing) {
      const previousAvatar = existing.avatarUrl ?? existing.image;
      const avatarChanged = Boolean(args.image && args.image !== previousAvatar);
      await ctx.db.patch(existing._id, {
        clerkId: args.clerkId,
        authId: args.clerkId,
        email: args.email,
        emailNormalized,
        name: args.name,
        image: args.image,
        avatarUrl: args.image ?? existing.avatarUrl,
        ...(avatarChanged ? { avatarUpdatedAt: now } : {}),
        ...(username && usernameLower
          ? { username, usernameLower }
          : {}),
        status: "online",
        lastSeenAt: now,
        ownerKey: existing.ownerKey ?? args.clerkId,
        updatedAt: now,
        ...(args.role ? { role: args.role } : {}),
      });
      return { userId: existing._id, created: false };
    }

    const userId = await ctx.db.insert("users", {
      clerkId: args.clerkId,
      authId: args.clerkId,
      email: args.email,
      emailNormalized,
      name: args.name,
      image: args.image,
      avatarUrl: args.image,
      avatarUpdatedAt: args.image ? now : undefined,
      ...(username && usernameLower ? { username, usernameLower } : {}),
      status: "online",
      lastSeenAt: now,
      ownerKey: args.clerkId,
      createdAt: now,
      updatedAt: now,
    });
    return { userId, created: true };
  },
});

/** Real-time username availability for the signup and username modal. */
export const checkUsernameAvailable = query({
  args: {
    username: v.string(),
    email: v.optional(v.string()),
    ownerKey: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const normalized = usernameLowerInput(args.username);
    if (!isValidUsername(normalized)) {
      return {
        available: false,
        valid: false,
        message: "Use 3-20 letters, numbers, _ or . only",
      };
    }
    const existing = await findUserByUsernameLower(ctx, normalized);
    if (!existing) {
      return { available: true, valid: true, message: "Username available" };
    }
    const actor = await findActorUser(ctx, {
      email: args.email,
      ownerKey: args.ownerKey,
    } as ActorInput);
    if (actor && String(actor._id) === String(existing._id)) {
      return { available: true, valid: true, message: "Username available" };
    }
    return {
      available: false,
      valid: true,
      message: "Username already taken",
    };
  },
});

/** Current user's Convex profile, including whether a username is set. */
export const getViewerProfile = query({
  args: actorFields,
  handler: async (ctx, args) => {
    const actor = await findActorUser(ctx, args as ActorInput);
    if (!actor) return null;
    const username = actor.username ? cleanUsernameInput(actor.username) : "";
    const usernameSet = Boolean(username && isValidUsername(actor.usernameLower));
    return {
      userId: actor._id as Id<"users">,
      name: actor.name,
      email: actor.email,
      avatarUrl: actor.avatarUrl ?? actor.image,
      avatarUpdatedAt: actor.avatarUpdatedAt,
      username: usernameSet ? username : "",
      usernameSet,
      needsUsername: !usernameSet,
      status: presenceOf(actor),
      lastSeenAt: actor.lastSeenAt,
    };
  },
});

/** Ensures the signed-in workspace user has a row in `users`. */
export const ensureUser = mutation({
  args: {
    ...actorFields,
    status: v.optional(statusValidator),
  },
  handler: async (ctx, args) => {
    try {
      const user = await ensureActorUser(ctx, args as ActorInput);
      // Every signed-in user gets persistent membership in the single default crew.
      await ensureDefaultCrewForUser(ctx, user);
      return {
        userId: user._id,
        username: user.username ?? "",
        usernameSet: Boolean(user.usernameLower),
      };
    } catch (error) {
      console.warn('[wryxhub-api] ensureUser handler error:', error);
      return { userId: null, username: "", usernameSet: false };
    }
  },
});

/** Alias used by auth flows: upsert without claiming a username automatically. */
export const upsertCurrentUser = mutation({
  args: {
    ...actorFields,
    avatarUrl: v.optional(v.string()),
    status: v.optional(statusValidator),
  },
  handler: async (ctx, args) => {
    try {
      const user = await ensureActorUser(ctx, args as ActorInput);
      return {
        userId: user._id,
        username: user.username ?? "",
        usernameSet: Boolean(user.usernameLower),
      };
    } catch (error) {
      console.warn('[wryxhub-api] upsertCurrentUser handler error:', error);
      return { userId: null, username: "", usernameSet: false };
    }
  },
});

/**
 * Updates the signed-in user's primary avatar. Convex reactive queries that
 * hydrate friends/inbox/clan avatars re-run automatically, and the timestamp
 * lets clients bust image caches without a full refresh.
 */
export const updateAvatar = mutation({
  args: {
    ...actorFields,
    avatarUrl: v.string(),
  },
  handler: async (ctx, args) => {
    const avatarUrl = args.avatarUrl.trim();
    if (!avatarUrl) throw new Error("Avatar image is required");
    const user = await ensureActorUser(ctx, args as ActorInput);
    const now = Date.now();
    await ctx.db.patch(user._id, {
      avatarUrl,
      image: avatarUrl,
      avatarUpdatedAt: now,
      updatedAt: now,
    });
    return {
      userId: user._id,
      avatarUrl,
      avatarUpdatedAt: now,
    };
  },
});

/** Registers a real local account in Convex with a unique username. */
export const registerUser = mutation({
  args: {
    name: v.string(),
    email: v.string(),
    username: v.string(),
    avatarUrl: v.optional(v.string()),
    ownerKey: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const name = args.name.trim();
    const email = normalizeEmail(args.email);
    if (name.length < 2) throw new Error("Enter your full name.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      throw new Error("Enter a valid email address.");
    }
    const existing = await findExistingForActor(ctx, email, args.ownerKey);
    const usernameLower = await assertUsernameAvailable(ctx, args.username, existing?._id);
    const username = cleanUsernameInput(args.username);

    const user = await ensureActorUser(ctx, {
      name,
      email,
      username,
      avatarUrl: args.avatarUrl,
      ownerKey: args.ownerKey ?? email,
      status: "online",
    });
    return {
      userId: user._id,
      username,
      usernameLower,
    };
  },
});

/** Claims or changes the unique username for the signed-in user. */
export const claimUsername = mutation({
  args: {
    ...actorFields,
    username: v.string(),
  },
  handler: async (ctx, args) => {
    const actor = await ensureActorUser(ctx, args as ActorInput);
    const usernameLower = await assertUsernameAvailable(ctx, args.username, actor._id);
    const username = cleanUsernameInput(args.username);
    await ctx.db.patch(actor._id, {
      username,
      usernameLower,
      updatedAt: Date.now(),
    });
    return {
      status: "ok",
      username,
      usernameLower,
      message: `Username @${username} claimed`,
    };
  },
});

/** Presence heartbeat (25s) plus focus/blur/visibility updates. */
export const updatePresence = mutation({
  args: {
    ...actorFields,
    status: v.optional(statusValidator),
  },
  handler: async (ctx, args) => {
    const user = await ensureActorUser(ctx, {
      ...args,
      status: args.status ?? "online",
    });
    return { userId: user._id, lastSeenAt: user.lastSeenAt, status: user.status };
  },
});

/** Legacy alias kept for existing callers. */
export const updateUserPresence = updatePresence;

export const getUserByClerkId = query({
  args: { clerkId: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (q) => q.eq("clerkId", args.clerkId))
      .unique();
  },
});

export const getUserByEmail = query({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", args.email))
      .unique();
  },
});

export const getCurrentUser = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;
    return await ctx.db
      .query("users")
      .withIndex("by_auth_id", (q) => q.eq("authId", identity.subject))
      .unique();
  },
});

// Keep unused helpers referenced to avoid build warnings in strict builds.
void initialsFor;
void formatClock;
