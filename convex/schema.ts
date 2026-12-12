import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  users: defineTable({
    email: v.string(),
    name: v.string(),
    image: v.optional(v.string()),
    createdAt: v.number(),
  }).index("by_email", ["email"]),

  members: defineTable({
    email: v.string(),
    joined: v.string(),
    lastSeen: v.string(),
    name: v.string(),
    role: v.union(
      v.literal("Owner"),
      v.literal("Admin"),
      v.literal("Member"),
      v.literal("Guest"),
    ),
    status: v.union(
      v.literal("Active"),
      v.literal("Invited"),
      v.literal("Suspended"),
    ),
    rooms: v.number(),
  })
    .index("by_status", ["status"])
    .index("by_role", ["role"])
    .index("by_email", ["email"]),

  rooms: defineTable({
    host: v.string(),
    kind: v.union(
      v.literal("Room"),
      v.literal("Party"),
      v.literal("Forum"),
    ),
    name: v.string(),
    opened: v.string(),
    people: v.number(),
    state: v.union(
      v.literal("Live"),
      v.literal("Scheduled"),
      v.literal("Ended"),
    ),
    topic: v.string(),
  })
    .index("by_state", ["state"])
    .index("by_kind", ["kind"]),

  reports: defineTable({
    opened: v.string(),
    reporter: v.string(),
    reason: v.string(),
    severity: v.union(
      v.literal("High"),
      v.literal("Medium"),
      v.literal("Low"),
    ),
    state: v.union(
      v.literal("Open"),
      v.literal("Reviewing"),
      v.literal("Resolved"),
    ),
    subject: v.string(),
  })
    .index("by_state", ["state"])
    .index("by_severity", ["severity"]),

  settings: defineTable({
    allowGuests: v.boolean(),
    aiDigest: v.boolean(),
    domain: v.string(),
    partyLimit: v.number(),
    requireApproval: v.boolean(),
    retentionDays: v.number(),
    workspace: v.string(),
  }),

  activities: defineTable({
    actor: v.string(),
    action: v.string(),
    at: v.string(),
    target: v.string(),
  })
    .index("by_actor", ["actor"])
    .index("by_date", ["at"]),

  filebaseFiles: defineTable({
    userId: v.id("users"),
    key: v.string(),
    fileName: v.string(),
    contentType: v.string(),
    size: v.number(),
    createdAt: v.number(),
  }).index("by_user", ["userId"]),
});
