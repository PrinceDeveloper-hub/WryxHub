import { query, mutation } from "../../_shared/stub.ts";
import { v } from "../../_shared/stub.ts";

// ============ Queries =================

export const getWorkspaceData = query({
  args: {},
  handler: async (ctx) => {
    const members = await ctx.db.query("members").collect();
    const rooms = await ctx.db.query("rooms").collect();
    const reports = await ctx.db.query("reports").collect();
    const settingsDocs = await ctx.db.query("settings").collect();
    const activity = await ctx.db.query("activities").order("desc").take(40);

    const settings = settingsDocs[0] || {
      workspace: "WryxHub HQ",
      domain: "wryxhub.com",
      allowGuests: true,
      requireApproval: false,
      aiDigest: true,
      partyLimit: 50,
      retentionDays: 30,
    };

    return {
      members,
      rooms,
      reports,
      settings,
      activity,
    };
  },
});

// ============ Mutations =================

export const inviteMember = mutation({
  args: {
    name: v.string(),
    email: v.string(),
    role: v.union(v.literal("Owner"), v.literal("Admin"), v.literal("Member"), v.literal("Guest")),
  },
  handler: async (ctx, args) => {
    const memberId = await ctx.db.insert("members", {
      name: args.name.trim(),
      email: args.email.trim().toLowerCase(),
      role: args.role,
      status: "Invited",
      joined: new Date().toISOString(),
      lastSeen: "",
      rooms: 0,
    });

    await ctx.db.insert("activities", {
      actor: "Workspace Admin",
      action: "Invited member",
      target: args.email.trim().toLowerCase(),
      at: new Date().toISOString(),
    });

    return memberId;
  },
});

export const setMemberRole = mutation({
  args: {
    id: v.id("members"),
    role: v.union(v.literal("Owner"), v.literal("Admin"), v.literal("Member"), v.literal("Guest")),
  },
  handler: async (ctx, args) => {
    const member = await ctx.db.get(args.id);
    if (!member) return;

    await ctx.db.patch(args.id, { role: args.role });
    await ctx.db.insert("activities", {
      actor: "Workspace Admin",
      action: "Changed role",
      target: `${member.name} → ${args.role}`,
      at: new Date().toISOString(),
    });
  },
});

export const setMemberStatus = mutation({
  args: {
    id: v.id("members"),
    status: v.union(v.literal("Active"), v.literal("Invited"), v.literal("Suspended")),
  },
  handler: async (ctx, args) => {
    const member = await ctx.db.get(args.id);
    if (!member) return;

    await ctx.db.patch(args.id, { status: args.status });
    await ctx.db.insert("activities", {
      actor: "Workspace Admin",
      action: args.status === "Suspended" ? "Suspended member" : "Restored member",
      target: member.name,
      at: new Date().toISOString(),
    });
  },
});

export const removeMember = mutation({
  args: {
    id: v.id("members"),
  },
  handler: async (ctx, args) => {
    const member = await ctx.db.get(args.id);
    if (!member || member.role === "Owner") return;

    await ctx.db.delete(args.id);
    await ctx.db.insert("activities", {
      actor: "Workspace Admin",
      action: "Removed member",
      target: member.name,
      at: new Date().toISOString(),
    });
  },
});

export const createRoom = mutation({
  args: {
    name: v.string(),
    kind: v.union(v.literal("Room"), v.literal("Party"), v.literal("Forum")),
    topic: v.string(),
  },
  handler: async (ctx, args) => {
    const roomId = await ctx.db.insert("rooms", {
      name: args.name.trim(),
      kind: args.kind,
      host: "Workspace Admin",
      topic: args.topic.trim() || "No topic set yet",
      people: 1,
      state: "Live",
      opened: new Date().toISOString(),
    });

    await ctx.db.insert("activities", {
      actor: "Workspace Admin",
      action: `Opened ${args.kind.toLowerCase()}`,
      target: args.name.trim(),
      at: new Date().toISOString(),
    });

    return roomId;
  },
});

export const endRoom = mutation({
  args: {
    id: v.id("rooms"),
  },
  handler: async (ctx, args) => {
    const room = await ctx.db.get(args.id);
    if (!room || room.state === "Ended") return;

    await ctx.db.patch(args.id, { state: "Ended", people: 0 });
    await ctx.db.insert("activities", {
      actor: "Workspace Admin",
      action: "Ended room",
      target: room.name,
      at: new Date().toISOString(),
    });
  },
});

export const setReportState = mutation({
  args: {
    id: v.id("reports"),
    state: v.union(v.literal("Open"), v.literal("Reviewing"), v.literal("Resolved")),
  },
  handler: async (ctx, args) => {
    const report = await ctx.db.get(args.id);
    if (!report) return;

    await ctx.db.patch(args.id, { state: args.state });
    await ctx.db.insert("activities", {
      actor: "Workspace Admin",
      action: args.state === "Resolved" ? "Resolved report" : "Reopened report",
      target: report.subject,
      at: new Date().toISOString(),
    });
  },
});

export const updateSettings = mutation({
  args: {
    workspace: v.optional(v.string()),
    domain: v.optional(v.string()),
    allowGuests: v.optional(v.boolean()),
    requireApproval: v.optional(v.boolean()),
    aiDigest: v.optional(v.boolean()),
    partyLimit: v.optional(v.number()),
    retentionDays: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const settingsDocs = await ctx.db.query("settings").collect();
    if (settingsDocs.length === 0) {
      await ctx.db.insert("settings", {
        workspace: args.workspace ?? "WryxHub HQ",
        domain: args.domain ?? "wryxhub.com",
        allowGuests: args.allowGuests ?? true,
        requireApproval: args.requireApproval ?? false,
        aiDigest: args.aiDigest ?? true,
        partyLimit: args.partyLimit ?? 50,
        retentionDays: args.retentionDays ?? 30,
      });
    } else {
      await ctx.db.patch(settingsDocs[0]._id, args);
    }

    await ctx.db.insert("activities", {
      actor: "Workspace Admin",
      action: "Updated settings",
      target: "Workspace",
      at: new Date().toISOString(),
    });
  },
});
