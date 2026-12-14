import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { resolveCaller, sameName } from "./lib/callSecurity";

/**
 * Persistent zone voice channels. Zones are the server/channel context; the
 * actual audio lives in a Jitsi room referenced by `callClientKey`.
 */

const callerArgs = {
  name: v.optional(v.string()),
  email: v.optional(v.string()),
};

export const list = query({
  args: { zoneExternalId: v.optional(v.string()), ...callerArgs },
  handler: async (ctx, args) => {
    const caller = await resolveCaller(ctx, args);
    if (!caller) return [];
    const query = ctx.db.query("voiceChannelPresence");
    const rows = args.zoneExternalId
      ? await query
          .withIndex("by_zone", (q) =>
            q.eq("zoneExternalId", args.zoneExternalId!),
          )
          .collect()
      : await query.collect();
    return rows.filter(
      (row) => row.status === "joined" && Date.now() - row.updatedAt < 5 * 60_000,
    );
  },
});

export const join = mutation({
  args: {
    zoneExternalId: v.string(),
    callClientKey: v.optional(v.string()),
    avatar: v.optional(v.string()),
    ...callerArgs,
  },
  handler: async (ctx, args) => {
    const caller = await resolveCaller(ctx, args);
    if (!caller) throw new Error("You must be signed in to join a voice channel");
    const zone = await ctx.db
      .query("zones")
      .withIndex("by_external_id", (q) => q.eq("externalId", args.zoneExternalId))
      .unique();
    if (!zone) throw new Error("Voice channel not found");

    const existing = await ctx.db
      .query("voiceChannelPresence")
      .withIndex("by_zone", (q) => q.eq("zoneExternalId", args.zoneExternalId))
      .collect();
    const mine = existing.find(
      (row) =>
        (caller.email && row.email === caller.email) ||
        sameName(row.name, caller.name),
    );
    const now = Date.now();
    if (mine) {
      await ctx.db.patch(mine._id, {
        status: "joined",
        avatar: args.avatar ?? mine.avatar,
        callClientKey: args.callClientKey ?? mine.callClientKey,
        updatedAt: now,
      });
      return mine._id;
    }
    return await ctx.db.insert("voiceChannelPresence", {
      zoneExternalId: args.zoneExternalId,
      name: caller.name,
      email: caller.email,
      avatar: args.avatar,
      status: "joined",
      isMuted: false,
      isDeafened: false,
      isCameraOn: false,
      isScreenSharing: false,
      callClientKey: args.callClientKey,
      updatedAt: now,
    });
  },
});

/** Keeps a silent listener visible in the presence list. */
export const heartbeat = mutation({
  args: { zoneExternalId: v.string(), ...callerArgs },
  handler: async (ctx, args) => {
    const caller = await resolveCaller(ctx, args);
    if (!caller) return;
    const rows = await ctx.db
      .query("voiceChannelPresence")
      .withIndex("by_zone", (q) => q.eq("zoneExternalId", args.zoneExternalId))
      .collect();
    const mine = rows.find(
      (row) =>
        row.status === "joined" &&
        ((caller.email && row.email === caller.email) ||
          sameName(row.name, caller.name)),
    );
    if (mine) await ctx.db.patch(mine._id, { updatedAt: Date.now() });
  },
});

export const leave = mutation({
  args: { zoneExternalId: v.string(), ...callerArgs },
  handler: async (ctx, args) => {
    const caller = await resolveCaller(ctx, args);
    if (!caller) return;
    const rows = await ctx.db
      .query("voiceChannelPresence")
      .withIndex("by_zone", (q) => q.eq("zoneExternalId", args.zoneExternalId))
      .collect();
    const mine = rows.find(
      (row) =>
        (caller.email && row.email === caller.email) ||
        sameName(row.name, caller.name),
    );
    if (mine) {
      await ctx.db.patch(mine._id, {
        status: "left",
        isScreenSharing: false,
        updatedAt: Date.now(),
      });
    }
  },
});

export const setMedia = mutation({
  args: {
    zoneExternalId: v.string(),
    isMuted: v.optional(v.boolean()),
    isDeafened: v.optional(v.boolean()),
    isCameraOn: v.optional(v.boolean()),
    isScreenSharing: v.optional(v.boolean()),
    ...callerArgs,
  },
  handler: async (ctx, args) => {
    const caller = await resolveCaller(ctx, args);
    if (!caller) return;
    const rows = await ctx.db
      .query("voiceChannelPresence")
      .withIndex("by_zone", (q) => q.eq("zoneExternalId", args.zoneExternalId))
      .collect();
    const mine = rows.find(
      (row) =>
        (caller.email && row.email === caller.email) ||
        sameName(row.name, caller.name),
    );
    if (!mine) return;
    await ctx.db.patch(mine._id, {
      ...(args.isMuted === undefined ? {} : { isMuted: args.isMuted }),
      ...(args.isDeafened === undefined ? {} : { isDeafened: args.isDeafened }),
      ...(args.isCameraOn === undefined ? {} : { isCameraOn: args.isCameraOn }),
      ...(args.isScreenSharing === undefined
        ? {}
        : { isScreenSharing: args.isScreenSharing }),
      updatedAt: Date.now(),
    });
  },
});
