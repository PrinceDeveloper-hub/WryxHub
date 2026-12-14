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

  // ============ New Communication Tables ============

  // Workspaces/Communities
  workspaces: defineTable({
    name: v.string(),
    slug: v.string(),
    description: v.optional(v.string()),
    image: v.optional(v.string()),
    ownerId: v.id("users"),
    isPublic: v.boolean(),
    requireApproval: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_slug", ["slug"]).index("by_owner", ["ownerId"]),

  // Workspace members
  workspaceMembers: defineTable({
    workspaceId: v.id("workspaces"),
    userId: v.id("users"),
    role: v.union(v.literal("Owner"), v.literal("Admin"), v.literal("Member"), v.literal("Guest")),
    status: v.union(v.literal("Active"), v.literal("Invited"), v.literal("Suspended")),
    joinedAt: v.number(),
    notificationPrefs: v.object({
      allMessages: v.boolean(),
      mentionsOnly: v.boolean(),
      none: v.boolean(),
    }),
  }).index("by_workspace", ["workspaceId"]).index("by_user", ["userId"]).index("by_workspace_user", ["workspaceId", "userId"]),

  // Channel categories
  channelCategories: defineTable({
    workspaceId: v.id("workspaces"),
    name: v.string(),
    position: v.number(),
    createdAt: v.number(),
  }).index("by_workspace", ["workspaceId"]),

  // Channels
  channels: defineTable({
    workspaceId: v.id("workspaces"),
    name: v.string(),
    description: v.optional(v.string()),
    type: v.union(v.literal("text"), v.literal("voice"), v.literal("announcement"), v.literal("forum")),
    categoryId: v.optional(v.id("channelCategories")),
    position: v.number(),
    isPrivate: v.boolean(),
    createdBy: v.id("users"),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_workspace", ["workspaceId"]).index("by_category", ["categoryId"]),

  // Messages
  messages: defineTable({
    channelId: v.id("channels"),
    userId: v.id("users"),
    content: v.string(),
    type: v.union(v.literal("default"), v.literal("reply"), v.literal("system")),
    replyTo: v.optional(v.id("messages")),
    attachments: v.array(v.object({
      url: v.string(),
      name: v.string(),
      type: v.string(),
      size: v.number(),
    })),
    editedAt: v.optional(v.number()),
    deletedAt: v.optional(v.number()),
    createdAt: v.number(),
  }).index("by_channel", ["channelId"]).index("by_channel_created", ["channelId", "createdAt"]).index("by_user", ["userId"]),

  // Message reactions
  messageReactions: defineTable({
    messageId: v.id("messages"),
    userId: v.id("users"),
    emoji: v.string(),
    createdAt: v.number(),
  }).index("by_message", ["messageId"]).index("by_message_user_emoji", ["messageId", "userId", "emoji"]),

  // Direct message conversations
  conversations: defineTable({
    type: v.union(v.literal("dm"), v.literal("group")),
    name: v.optional(v.string()),
    image: v.optional(v.string()),
    createdBy: v.id("users"),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_user", ["createdBy"]),

  // Conversation participants
  conversationParticipants: defineTable({
    conversationId: v.id("conversations"),
    userId: v.id("users"),
    joinedAt: v.number(),
    lastReadAt: v.optional(v.number()),
  }).index("by_conversation", ["conversationId"]).index("by_user", ["userId"]).index("by_conversation_user", ["conversationId", "userId"]),

  // DM messages
  dmMessages: defineTable({
    conversationId: v.id("conversations"),
    userId: v.id("users"),
    content: v.string(),
    type: v.union(v.literal("default"), v.literal("reply"), v.literal("system")),
    replyTo: v.optional(v.id("dmMessages")),
    attachments: v.array(v.object({
      url: v.string(),
      name: v.string(),
      type: v.string(),
      size: v.number(),
    })),
    editedAt: v.optional(v.number()),
    deletedAt: v.optional(v.number()),
    createdAt: v.number(),
  }).index("by_conversation", ["conversationId"]).index("by_conversation_created", ["conversationId", "createdAt"]).index("by_user", ["userId"]),

  // Voice rooms (persistent Discord-style)
  voiceRooms: defineTable({
    workspaceId: v.id("workspaces"),
    channelId: v.optional(v.id("channels")),
    name: v.string(),
    type: v.union(v.literal("persistent"), v.literal("ad-hoc")),
    maxParticipants: v.optional(v.number()),
    isPrivate: v.boolean(),
    createdBy: v.id("users"),
    livekitRoomName: v.string(),
    createdAt: v.number(),
    endedAt: v.optional(v.number()),
  }).index("by_workspace", ["workspaceId"]).index("by_channel", ["channelId"]),

  // Voice room participants (real-time presence)
  voiceRoomParticipants: defineTable({
    voiceRoomId: v.id("voiceRooms"),
    userId: v.id("users"),
    joinedAt: v.number(),
    leftAt: v.optional(v.number()),
    isMuted: v.boolean(),
    isDeafened: v.boolean(),
    isSpeaking: v.boolean(),
    volume: v.number(),
  }).index("by_voice_room", ["voiceRoomId"]).index("by_user", ["userId"]),

  // Meetings (scheduled and instant)
  meetings: defineTable({
    workspaceId: v.optional(v.id("workspaces")),
    channelId: v.optional(v.id("channels")),
    conversationId: v.optional(v.id("conversations")),
    title: v.string(),
    description: v.optional(v.string()),
    hostId: v.id("users"),
    scheduledStart: v.optional(v.number()),
    scheduledEnd: v.optional(v.number()),
    actualStart: v.optional(v.number()),
    actualEnd: v.optional(v.number()),
    livekitRoomName: v.string(),
    settings: v.object({
      waitingRoom: v.boolean(),
      autoRecord: v.boolean(),
      allowScreenShare: v.boolean(),
      allowChat: v.boolean(),
      allowReactions: v.boolean(),
      muteOnEntry: v.boolean(),
    }),
    status: v.union(v.literal("scheduled"), v.literal("live"), v.literal("ended"), v.literal("cancelled")),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_workspace", ["workspaceId"]).index("by_host", ["hostId"]).index("by_status", ["status"]).index("by_livekit_room", ["livekitRoomName"]),

  // Meeting participants
  meetingParticipants: defineTable({
    meetingId: v.id("meetings"),
    userId: v.id("users"),
    role: v.union(v.literal("host"), v.literal("cohost"), v.literal("participant")),
    joinedAt: v.optional(v.number()),
    leftAt: v.optional(v.number()),
    isMuted: v.boolean(),
    isCameraOn: v.boolean(),
    isScreenSharing: v.boolean(),
    handRaised: v.boolean(),
    handRaisedAt: v.optional(v.number()),
  }).index("by_meeting", ["meetingId"]).index("by_user", ["userId"]).index("by_meeting_user", ["meetingId", "userId"]),

  // Meeting chat messages
  meetingMessages: defineTable({
    meetingId: v.id("meetings"),
    userId: v.id("users"),
    content: v.string(),
    type: v.union(v.literal("default"), v.literal("system")),
    createdAt: v.number(),
  }).index("by_meeting", ["meetingId"]).index("by_meeting_created", ["meetingId", "createdAt"]),

  // User presence
  userPresence: defineTable({
    userId: v.id("users"),
    status: v.union(v.literal("online"), v.literal("idle"), v.literal("dnd"), v.literal("offline")),
    customStatus: v.optional(v.string()),
    customStatusExpiresAt: v.optional(v.number()),
    lastActiveAt: v.number(),
    clientInfo: v.optional(v.object({
      platform: v.string(),
      appVersion: v.string(),
    })),
  }).index("by_user", ["userId"]).index("by_status", ["status"]),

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
    reportedMessageId: v.optional(v.id("messages")),
    reportedDmMessageId: v.optional(v.id("dmMessages")),
    reason: v.string(),
    severity: v.union(v.literal("High"), v.literal("Medium"), v.literal("Low")),
    category: v.union(v.literal("harassment"), v.literal("spam"), v.literal("inappropriate"), v.literal("impersonation"), v.literal("other")),
    state: v.union(v.literal("Open"), v.literal("Reviewing"), v.literal("Resolved"), v.literal("Dismissed")),
    resolvedBy: v.optional(v.id("users")),
    resolvedAt: v.optional(v.number()),
    createdAt: v.number(),
  }).index("by_reporter", ["reporterId"]).index("by_reported_user", ["reportedUserId"]).index("by_state", ["state"]).index("by_severity", ["severity"]),

  // ============ Zones ============

  // A zone is an independent space with its own slug, data and members.
  zones: defineTable({
    workspaceId: v.string(),
    name: v.string(),
    slug: v.string(),
    description: v.optional(v.string()),
    icon: v.string(),
    visibility: v.union(v.literal("public"), v.literal("private")),
    createdBy: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
    archivedAt: v.optional(v.number()),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_workspace_slug", ["workspaceId", "slug"])
    .index("by_slug", ["slug"])
    .index("by_creator", ["createdBy"]),

  // Membership and per-zone role. Owner and Admin may manage the zone.
  zoneMembers: defineTable({
    zoneId: v.id("zones"),
    userId: v.string(),
    role: v.union(v.literal("Owner"), v.literal("Admin"), v.literal("Member")),
    joinedAt: v.number(),
  })
    .index("by_zone", ["zoneId"])
    .index("by_zone_user", ["zoneId", "userId"])
    .index("by_user", ["userId"]),

  // Shareable invites for private zones.
  zoneInvitations: defineTable({
    zoneId: v.id("zones"),
    email: v.optional(v.string()),
    code: v.string(),
    role: v.union(v.literal("Admin"), v.literal("Member")),
    invitedBy: v.string(),
    maxUses: v.optional(v.number()),
    uses: v.number(),
    expiresAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_zone", ["zoneId"])
    .index("by_code", ["code"])
    .index("by_email", ["email"]),

  // Zone conversations. Queries on this table are live subscriptions.
  zoneMessages: defineTable({
    zoneId: v.id("zones"),
    channelId: v.string(),
    authorId: v.string(),
    content: v.string(),
    replyTo: v.optional(v.id("zoneMessages")),
    editedAt: v.optional(v.number()),
    deletedAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_zone", ["zoneId"])
    .index("by_zone_created", ["zoneId", "createdAt"])
    .index("by_zone_channel_created", ["zoneId", "channelId", "createdAt"])
    .index("by_author", ["authorId"]),

  zoneMessageReactions: defineTable({
    messageId: v.id("zoneMessages"),
    userId: v.string(),
    emoji: v.string(),
    createdAt: v.number(),
  })
    .index("by_message", ["messageId"])
    .index("by_message_user_emoji", ["messageId", "userId", "emoji"]),

  // ============ Study Zone ============

  // Study material uploaded by a signed-in member. The file bytes live in
  // Convex storage; this row keeps the metadata and the Study category.
  studyFiles: defineTable({
    zoneSlug: v.string(),
    uploaderEmail: v.string(),
    uploaderName: v.string(),
    uploaderAvatar: v.optional(v.string()),
    storageId: v.id("_storage"),
    sha256: v.optional(v.string()),
    fileName: v.string(),
    contentType: v.string(),
    size: v.number(),
    category: v.union(
      v.literal("Lecture Notes"),
      v.literal("Assignments"),
      v.literal("Question Papers"),
      v.literal("Presentations"),
      v.literal("Reference Books"),
      v.literal("Other Resources"),
    ),
    textStatus: v.optional(
      v.union(
        v.literal("pending"),
        v.literal("ready"),
        v.literal("unsupported"),
        v.literal("failed"),
      ),
    ),
    createdAt: v.number(),
  })
    .index("by_zone_created", ["zoneSlug", "createdAt"])
    .index("by_uploader", ["uploaderEmail"]),

  // Extracted text chunks, used as the AI Tutor's document context.
  studyFileChunks: defineTable({
    fileId: v.id("studyFiles"),
    chunkIndex: v.number(),
    text: v.string(),
    page: v.optional(v.number()),
  }).index("by_file", ["fileId", "chunkIndex"]),

  studyConversations: defineTable({
    ownerEmail: v.string(),
    zoneSlug: v.string(),
    title: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_owner_updated", ["ownerEmail", "updatedAt"]),

  studyMessages: defineTable({
    conversationId: v.id("studyConversations"),
    role: v.union(v.literal("user"), v.literal("assistant")),
    content: v.string(),
    citations: v.optional(
      v.array(
        v.object({
          fileName: v.string(),
          page: v.optional(v.number()),
          snippet: v.string(),
        }),
      ),
    ),
    createdAt: v.number(),
  }).index("by_conversation_created", ["conversationId", "createdAt"]),

  // Server-side usage log for the AI rate limit.
  studyAiUsage: defineTable({
    ownerEmail: v.string(),
    kind: v.union(v.literal("tutor"), v.literal("quiz")),
    createdAt: v.number(),
  }).index("by_owner_kind_created", ["ownerEmail", "kind", "createdAt"]),

  studyQuizzes: defineTable({
    ownerEmail: v.string(),
    title: v.string(),
    source: v.string(),
    difficulty: v.union(v.literal("easy"), v.literal("medium"), v.literal("hard")),
    questions: v.array(
      v.object({
        type: v.union(
          v.literal("multiple-choice"),
          v.literal("true-false"),
          v.literal("short-answer"),
        ),
        prompt: v.string(),
        options: v.array(v.string()),
        answer: v.string(),
        explanation: v.string(),
      }),
    ),
    createdAt: v.number(),
  }).index("by_owner_created", ["ownerEmail", "createdAt"]),

  studyQuizAttempts: defineTable({
    quizId: v.id("studyQuizzes"),
    ownerEmail: v.string(),
    score: v.number(),
    total: v.number(),
    answers: v.array(
      v.object({
        questionIndex: v.number(),
        response: v.string(),
        correct: v.boolean(),
        correctAnswer: v.string(),
        explanation: v.string(),
      }),
    ),
    createdAt: v.number(),
  })
    .index("by_owner_created", ["ownerEmail", "createdAt"])
    .index("by_quiz", ["quizId"]),

  studyGoals: defineTable({
    ownerEmail: v.string(),
    subject: v.string(),
    topic: v.string(),
    deadline: v.number(),
    createdAt: v.number(),
  }).index("by_owner_created", ["ownerEmail", "createdAt"]),

  studyTasks: defineTable({
    goalId: v.id("studyGoals"),
    ownerEmail: v.string(),
    title: v.string(),
    kind: v.union(v.literal("topic"), v.literal("revision")),
    dueAt: v.optional(v.number()),
    completed: v.boolean(),
    completedAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_goal", ["goalId"])
    .index("by_owner_completed", ["ownerEmail", "completed"]),

  // Workspace invitations
  workspaceInvitations: defineTable({
    workspaceId: v.id("workspaces"),
    email: v.optional(v.string()),
    code: v.string(),
    role: v.union(v.literal("Admin"), v.literal("Member"), v.literal("Guest")),
    invitedBy: v.id("users"),
    maxUses: v.optional(v.number()),
    uses: v.number(),
    expiresAt: v.optional(v.number()),
    createdAt: v.number(),
  }).index("by_workspace", ["workspaceId"]).index("by_code", ["code"]).index("by_email", ["email"]),
});
