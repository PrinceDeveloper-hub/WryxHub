import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  // ============ Existing Tables (Extended) ============
  
  users: defineTable({
    email: v.string(),
    name: v.string(),
    image: v.optional(v.string()),
    clerkId: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_email", ["email"]).index("by_clerk_id", ["clerkId"]),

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

  // Files live in Convex cloud file storage; this row keeps the metadata.
  files: defineTable({
    userId: v.id("users"),
    storageId: v.id("_storage"),
    fileName: v.string(),
    contentType: v.string(),
    size: v.number(),
    createdAt: v.number(),
  }).index("by_user", ["userId"]),

  // ============ App Communication Tables ============
  // These tables mirror the shapes the UI actually renders (see src/types.ts):
  // ZoneItem, ChatMessage, InboxMessage, CallParticipant and DiscoverCrew.

  // Zones shown in the left sidebar.
  zones: defineTable({
    externalId: v.string(),
    name: v.string(),
    icon: v.string(),
    iconColorClass: v.string(),
    onlineMembers: v.number(),
    messageCount: v.number(),
    description: v.string(),
    shieldOn: v.optional(v.boolean()),
    bitrate: v.optional(v.string()),
    bannerImage: v.optional(v.string()),
    position: v.number(),
  })
    .index("by_external_id", ["externalId"])
    .index("by_position", ["position"]),

  // Zone channel messages (Dashboard, Crew lobby, Dev zone).
  chatMessages: defineTable({
    externalId: v.string(),
    zoneId: v.string(),
    channelId: v.string(),
    authorName: v.string(),
    authorAvatar: v.optional(v.string()),
    authorInitials: v.optional(v.string()),
    authorRingClass: v.optional(v.string()),
    isApp: v.optional(v.boolean()),
    appIcon: v.optional(v.string()),
    text: v.string(),
    inlineIcon: v.optional(v.string()),
    inlineIconColorClass: v.optional(v.string()),
    inlineSuffix: v.optional(v.string()),
    timestamp: v.string(),
    reactions: v.array(
      v.object({
        id: v.string(),
        icon: v.string(),
        iconColorClass: v.string(),
        count: v.number(),
        reacted: v.boolean(),
      }),
    ),
    meetingCard: v.optional(
      v.object({
        title: v.string(),
        schedule: v.string(),
        description: v.string(),
        attending: v.number(),
      }),
    ),
    attachmentImage: v.optional(v.string()),
    createdAt: v.number(),
    editedAt: v.optional(v.number()),
    deletedAt: v.optional(v.number()),
  })
    .index("by_external_id", ["externalId"])
    .index("by_zone_channel", ["zoneId", "channelId"])
    .index("by_created", ["createdAt"]),

  // Discoverable crews.
  crews: defineTable({
    externalId: v.string(),
    name: v.string(),
    category: v.union(v.literal("esports"), v.literal("rpg"), v.literal("indie")),
    members: v.number(),
    online: v.number(),
    image: v.string(),
    joined: v.boolean(),
    description: v.optional(v.string()),
    featured: v.optional(v.boolean()),
  })
    .index("by_external_id", ["externalId"])
    .index("by_joined", ["joined"]),

  // Crew roster entries.
  crewMembers: defineTable({
    crewExternalId: v.string(),
    memberName: v.string(),
    role: v.string(),
    joinedAt: v.number(),
  })
    .index("by_crew", ["crewExternalId"])
    .index("by_crew_member", ["crewExternalId", "memberName"]),

  // Inbox threads: 1:1 direct messages ("dm") and created groups ("clan").
  inboxThreads: defineTable({
    externalId: v.string(),
    kind: v.union(v.literal("dm"), v.literal("clan")),
    title: v.string(),
    avatar: v.optional(v.string()),
    initials: v.optional(v.string()),
    ringClass: v.optional(v.string()),
    isBot: v.optional(v.boolean()),
    botIcon: v.optional(v.string()),
    tag: v.optional(v.union(v.literal("Party Invite"), v.literal("@Mention"), v.literal("Direct"))),
    tagStyleClass: v.optional(v.string()),
    category: v.union(v.literal("mentions"), v.literal("invites"), v.literal("direct")),
    channelLabel: v.string(),
    summary: v.string(),
    lastMessageAt: v.number(),
    unreadCount: v.number(),
    muted: v.boolean(),
    members: v.array(
      v.object({
        name: v.string(),
        avatar: v.optional(v.string()),
        initials: v.optional(v.string()),
        role: v.optional(v.string()),
      }),
    ),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_external_id", ["externalId"])
    .index("by_kind", ["kind"])
    .index("by_last_message", ["lastMessageAt"]),

  // Messages inside an inbox thread, oldest first.
  inboxMessages: defineTable({
    threadId: v.id("inboxThreads"),
    authorName: v.string(),
    authorAvatar: v.optional(v.string()),
    authorInitials: v.optional(v.string()),
    text: v.string(),
    kind: v.union(v.literal("text"), v.literal("system"), v.literal("call")),
    callKind: v.optional(v.union(v.literal("voice"), v.literal("video"))),
    callStatus: v.optional(
      v.union(v.literal("started"), v.literal("ended"), v.literal("missed")),
    ),
    timestamp: v.string(),
    editedAt: v.optional(v.number()),
    deletedAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_thread", ["threadId"])
    .index("by_thread_created", ["threadId", "createdAt"]),

  // One row per voice/video call session (1:1, clan or party room).
  callRooms: defineTable({
    clientKey: v.string(),
    kind: v.union(v.literal("voice"), v.literal("video")),
    scope: v.union(v.literal("direct"), v.literal("clan"), v.literal("party")),
    title: v.string(),
    threadExternalId: v.optional(v.string()),
    livekitRoomName: v.string(),
    status: v.union(v.literal("ringing"), v.literal("live"), v.literal("ended")),
    startedBy: v.string(),
    startedAt: v.number(),
    endedAt: v.optional(v.number()),
  })
    .index("by_client_key", ["clientKey"])
    .index("by_status", ["status"])
    .index("by_livekit_room", ["livekitRoomName"]),

  // Who was invited to / joined a call.
  callParticipants: defineTable({
    callRoomId: v.id("callRooms"),
    name: v.string(),
    avatar: v.optional(v.string()),
    initials: v.optional(v.string()),
    role: v.union(v.literal("host"), v.literal("guest")),
    status: v.union(
      v.literal("invited"),
      v.literal("joined"),
      v.literal("left"),
      v.literal("declined"),
    ),
    isMuted: v.boolean(),
    isCameraOn: v.boolean(),
    isScreenSharing: v.boolean(),
    joinedAt: v.optional(v.number()),
    leftAt: v.optional(v.number()),
  })
    .index("by_call", ["callRoomId"])
    .index("by_call_name", ["callRoomId", "name"]),

  // In-call chat.
  callMessages: defineTable({
    callRoomId: v.id("callRooms"),
    authorName: v.string(),
    authorAvatar: v.optional(v.string()),
    text: v.string(),
    createdAt: v.number(),
  }).index("by_call_created", ["callRoomId", "createdAt"]),

  // Notifications
  notifications: defineTable({
    userId: v.id("users"),
    type: v.union(
      v.literal("message"),
      v.literal("mention"),
      v.literal("dm"),
      v.literal("call_incoming"),
      v.literal("call_missed"),
      v.literal("meeting_invite"),
      v.literal("meeting_reminder"),
      v.literal("meeting_started"),
      v.literal("reaction"),
      v.literal("reply"),
      v.literal("invite"),
      v.literal("role_change"),
    ),
    title: v.string(),
    body: v.string(),
    data: v.optional(v.any()),
    readAt: v.optional(v.number()),
    createdAt: v.number(),
  }).index("by_user", ["userId"]).index("by_user_unread", ["userId", "readAt"]).index("by_user_created", ["userId", "createdAt"]),

  // Push notification subscriptions
  pushSubscriptions: defineTable({
    userId: v.id("users"),
    endpoint: v.string(),
    p256dh: v.string(),
    auth: v.string(),
    userAgent: v.optional(v.string()),
    createdAt: v.number(),
  }).index("by_user", ["userId"]),

  // User settings/preferences
  userSettings: defineTable({
    userId: v.id("users"),
    theme: v.union(v.literal("light"), v.literal("dark"), v.literal("system")),
    notifications: v.object({
      email: v.boolean(),
      push: v.boolean(),
      desktop: v.boolean(),
      sounds: v.boolean(),
      mentions: v.boolean(),
      dms: v.boolean(),
      calls: v.boolean(),
      meetings: v.boolean(),
    }),
    privacy: v.object({
      showOnlineStatus: v.boolean(),
      allowDMsFrom: v.union(v.literal("everyone"), v.literal("workspace_members"), v.literal("contacts"), v.literal("none")),
      readReceipts: v.boolean(),
    }),
    appearance: v.object({
      messageDisplay: v.union(v.literal("compact"), v.literal("comfortable")),
      showAvatars: v.boolean(),
      animateEmojis: v.boolean(),
      reduceMotion: v.boolean(),
    }),
    devices: v.object({
      defaultCameraId: v.optional(v.string()),
      defaultMicrophoneId: v.optional(v.string()),
      defaultSpeakerId: v.optional(v.string()),
      mirrorVideo: v.boolean(),
      noiseSuppression: v.boolean(),
      echoCancellation: v.boolean(),
      videoQuality: v.union(v.literal("auto"), v.literal("720p"), v.literal("1080p"), v.literal("4k")),
    }),
    keyboardShortcuts: v.boolean(),
    language: v.string(),
    timezone: v.string(),
    updatedAt: v.number(),
  }).index("by_user", ["userId"]),

  // Blocked users
  blockedUsers: defineTable({
    blockerId: v.id("users"),
    blockedId: v.id("users"),
    createdAt: v.number(),
  }).index("by_blocker", ["blockerId"]).index("by_blocked", ["blockedId"]).index("by_blocker_blocked", ["blockerId", "blockedId"]),

  // User reports (enhanced)
  userReports: defineTable({
    reporterId: v.id("users"),
    reportedUserId: v.optional(v.id("users")),
    reportedMessageId: v.optional(v.id("chatMessages")),
    reportedInboxMessageId: v.optional(v.id("inboxMessages")),
    reason: v.string(),
    severity: v.union(v.literal("High"), v.literal("Medium"), v.literal("Low")),
    category: v.union(v.literal("harassment"), v.literal("spam"), v.literal("inappropriate"), v.literal("impersonation"), v.literal("other")),
    state: v.union(v.literal("Open"), v.literal("Reviewing"), v.literal("Resolved"), v.literal("Dismissed")),
    resolvedBy: v.optional(v.id("users")),
    resolvedAt: v.optional(v.number()),
    createdAt: v.number(),
  }).index("by_reporter", ["reporterId"]).index("by_reported_user", ["reportedUserId"]).index("by_state", ["state"]).index("by_severity", ["severity"]),
});
