import { query, mutation } from "./_generated/server";
import { v } from "convex/values";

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
      actor: "Maya Okafor",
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
      actor: "Maya Okafor",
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
      actor: "Maya Okafor",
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
      actor: "Maya Okafor",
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
      host: "Maya Okafor",
      topic: args.topic.trim() || "No topic set yet",
      people: 1,
      state: "Live",
      opened: new Date().toISOString(),
    });

    await ctx.db.insert("activities", {
      actor: "Maya Okafor",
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
      actor: "Maya Okafor",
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
      actor: "Maya Okafor",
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
      actor: "Maya Okafor",
      action: "Updated settings",
      target: "Workspace",
      at: new Date().toISOString(),
    });
  },
});

export const seedWorkspace = mutation({
  args: {},
  handler: async (ctx) => {
    // Clear existing tables
    const members = await ctx.db.query("members").collect();
    for (const m of members) await ctx.db.delete(m._id);

    const rooms = await ctx.db.query("rooms").collect();
    for (const r of rooms) await ctx.db.delete(r._id);

    const reports = await ctx.db.query("reports").collect();
    for (const rep of reports) await ctx.db.delete(rep._id);

    const settings = await ctx.db.query("settings").collect();
    for (const s of settings) await ctx.db.delete(s._id);

    const activities = await ctx.db.query("activities").collect();
    for (const a of activities) await ctx.db.delete(a._id);

    const MINUTE = 60_000;
    const HOUR = 60 * MINUTE;
    const DAY = 24 * HOUR;

    function ago(ms: number) {
      return new Date(Date.now() - ms).toISOString();
    }

    function later(ms: number) {
      return new Date(Date.now() + ms).toISOString();
    }

    // Insert members
    const memberData = [
      { name: "Maya Okafor", email: "maya@wryxhub.com", role: "Owner" as const, status: "Active" as const, joined: ago(310 * DAY), lastSeen: ago(2 * MINUTE), rooms: 6 },
      { name: "Dev Raman", email: "dev@wryxhub.com", role: "Admin" as const, status: "Active" as const, joined: ago(280 * DAY), lastSeen: ago(18 * MINUTE), rooms: 5 },
      { name: "Kenji Mori", email: "kenji@wryxhub.com", role: "Admin" as const, status: "Active" as const, joined: ago(190 * DAY), lastSeen: ago(52 * MINUTE), rooms: 4 },
      { name: "Lina Sørensen", email: "lina@wryxhub.com", role: "Member" as const, status: "Active" as const, joined: ago(240 * DAY), lastSeen: ago(11 * MINUTE), rooms: 4 },
      { name: "Tobias Krantz", email: "tobias@wryxhub.com", role: "Member" as const, status: "Active" as const, joined: ago(160 * DAY), lastSeen: ago(3 * HOUR), rooms: 3 },
      { name: "Priya Nair", email: "priya@wryxhub.com", role: "Member" as const, status: "Active" as const, joined: ago(145 * DAY), lastSeen: ago(5 * HOUR), rooms: 3 },
      { name: "Ruth Adeyemi", email: "ruth@wryxhub.com", role: "Member" as const, status: "Active" as const, joined: ago(120 * DAY), lastSeen: ago(9 * HOUR), rooms: 2 },
      { name: "Sana Qureshi", email: "sana@wryxhub.com", role: "Member" as const, status: "Active" as const, joined: ago(98 * DAY), lastSeen: ago(26 * HOUR), rooms: 2 },
      { name: "Nina Horvat", email: "nina@wryxhub.com", role: "Member" as const, status: "Active" as const, joined: ago(74 * DAY), lastSeen: ago(2 * DAY), rooms: 2 },
      { name: "Marcus Bell", email: "marcus@partner.co", role: "Guest" as const, status: "Active" as const, joined: ago(40 * DAY), lastSeen: ago(4 * HOUR), rooms: 1 },
      { name: "Ana Ferreira", email: "ana@wryxhub.com", role: "Member" as const, status: "Invited" as const, joined: ago(2 * DAY), lastSeen: "", rooms: 0 },
      { name: "Ollie Grant", email: "ollie@studio.dev", role: "Guest" as const, status: "Invited" as const, joined: ago(20 * HOUR), lastSeen: "", rooms: 0 },
      { name: "Jon Park", email: "jon@wryxhub.com", role: "Member" as const, status: "Suspended" as const, joined: ago(210 * DAY), lastSeen: ago(12 * DAY), rooms: 0 },
      { name: "Wes Cole", email: "wes@wryxhub.com", role: "Member" as const, status: "Suspended" as const, joined: ago(64 * DAY), lastSeen: ago(31 * DAY), rooms: 0 },
    ];
    for (const m of memberData) {
      await ctx.db.insert("members", m);
    }

    // Insert rooms
    const roomData = [
      { name: "Weekly sync", kind: "Room" as const, host: "Maya Okafor", topic: "Q4 launch scope and open decisions", people: 8, state: "Live" as const, opened: ago(34 * MINUTE) },
      { name: "Design critique", kind: "Room" as const, host: "Lina Sørensen", topic: "Console navigation, second pass", people: 5, state: "Live" as const, opened: ago(12 * MINUTE) },
      { name: "Launch room", kind: "Party" as const, host: "Dev Raman", topic: "Release day war room", people: 14, state: "Live" as const, opened: ago(2 * HOUR) },
      { name: "Release notes", kind: "Forum" as const, host: "Sana Qureshi", topic: "Drafting the 0.9 changelog", people: 11, state: "Live" as const, opened: ago(5 * HOUR) },
      { name: "Incident review", kind: "Room" as const, host: "Kenji Mori", topic: "Queue delay on Tuesday", people: 9, state: "Scheduled" as const, opened: later(3 * HOUR) },
      { name: "Swag brainstorm", kind: "Party" as const, host: "Priya Nair", topic: "What we send to early teams", people: 6, state: "Scheduled" as const, opened: later(26 * HOUR) },
      { name: "Board prep", kind: "Room" as const, host: "Maya Okafor", topic: "Numbers walkthrough", people: 4, state: "Ended" as const, opened: ago(2 * DAY) },
    ];
    for (const r of roomData) {
      await ctx.db.insert("rooms", r);
    }

    // Insert reports
    const reportData = [
      { subject: "Harassment in Design critique", reporter: "Ana Ferreira", reason: "Two messages targeted a member's work after they left the room.", severity: "High" as const, state: "Open" as const, opened: ago(48 * MINUTE) },
      { subject: "Recording shared outside workspace", reporter: "Tobias Krantz", reason: "A party recording link was posted in a public channel.", severity: "High" as const, state: "Reviewing" as const, opened: ago(6 * HOUR) },
      { subject: "Impersonation in Launch room", reporter: "Marcus Bell", reason: "Display name matches a staff member, email domain does not.", severity: "High" as const, state: "Open" as const, opened: ago(20 * HOUR) },
      { subject: "Spam invites from external account", reporter: "Ruth Adeyemi", reason: "Six guest invites sent within a minute from one account.", severity: "Medium" as const, state: "Open" as const, opened: ago(29 * HOUR) },
      { subject: "Repeated off-topic posts", reporter: "Lina Sørensen", reason: "Forum thread drifted across several unrelated topics.", severity: "Low" as const, state: "Resolved" as const, opened: ago(4 * DAY) },
    ];
    for (const rep of reportData) {
      await ctx.db.insert("reports", rep);
    }

    // Insert settings
    await ctx.db.insert("settings", {
      workspace: "WryxHub HQ",
      domain: "wryxhub.com",
      allowGuests: true,
      requireApproval: false,
      aiDigest: true,
      partyLimit: 50,
      retentionDays: 30,
    });

    // Insert activities
    const activityData = [
      { actor: "Dev Raman", action: "Opened party", target: "Launch room", at: ago(2 * HOUR) },
      { actor: "Kenji Mori", action: "Scheduled room", target: "Incident review", at: ago(4 * HOUR) },
      { actor: "Maya Okafor", action: "Invited member", target: "ana@wryxhub.com", at: ago(2 * DAY) },
      { actor: "Maya Okafor", action: "Suspended member", target: "Jon Park", at: ago(12 * DAY) },
      { actor: "Kenji Mori", action: "Resolved report", target: "Repeated off-topic posts", at: ago(4 * DAY) },
      { actor: "Dev Raman", action: "Updated settings", target: "Guest access", at: ago(9 * DAY) },
    ];
    for (const act of activityData) {
      await ctx.db.insert("activities", act);
    }
  },
});
