import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  // ============ Existing Tables (Extended) ============

  users: defineTable({
    email: v.string(),
    name: v.string(),
    image: v.optional(v.string()),
    clerkId: v.optional(v.string()),
    authId: v.optional(v.string()),
    username: v.optional(v.string()),
    usernameLower: v.optional(v.string()),
    emailNormalized: v.optional(v.string()),
    avatarUrl: v.optional(v.string()),
    /** Timestamp of the last avatar change; used to bust image caches. */
    avatarUpdatedAt: v.optional(v.number()),
    status: v.optional(
      v.union(v.literal("online"), v.literal("idle"), v.literal("dnd"), v.literal("offline")),
    ),
    lastSeenAt: v.optional(v.number()),
    bio: v.optional(v.string()),
    tag: v.optional(v.string()),
    ownerKey: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_email", ["email"])
    .index("by_clerk_id", ["clerkId"])
    .index("by_auth_id", ["authId"])
    .index("by_username_lower", ["usernameLower"])
    .index("by_email_normalized", ["emailNormalized"])
    .index("by_owner_key", ["ownerKey"]),

  friendRequests: defineTable({
    senderId: v.id("users"),
    receiverId: v.id("users"),
    status: v.union(
      v.literal("pending"),
      v.literal("accepted"),
      v.literal("declined"),
      v.literal("blocked"),
    ),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_receiver_status", ["receiverId", "status"])
    .index("by_sender_status", ["senderId", "status"])
    .index("by_pair", ["senderId", "receiverId"]),

  friendships: defineTable({
    userId: v.id("users"),
    friendId: v.id("users"),
    createdAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_pair", ["userId", "friendId"]),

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

  callRooms: defineTable({
    clientKey: v.string(),
    kind: v.union(v.literal("voice"), v.literal("video")),
    scope: v.union(
      v.literal("direct"),
      v.literal("clan"),
      v.literal("party"),
      v.literal("voice-channel"),
    ),
    title: v.string(),
    threadExternalId: v.optional(v.string()),
    zoneExternalId: v.optional(v.string()),
    startedBy: v.string(),
    startedByEmail: v.optional(v.string()),
    startedAt: v.number(),
    lastActivityAt: v.number(),
    status: v.union(v.literal("live"), v.literal("ringing"), v.literal("ended")),
    // Optional so calls created before the native-WebRTC migration (which used
    // provider room names) still validate. New rows always set it.
    webrtcRoomName: v.optional(v.string()),
    // Legacy provider room names kept optional for pre-migration rows.
    jitsiRoomName: v.optional(v.string()),
    livekitRoomName: v.optional(v.string()),
    maxParticipants: v.optional(v.number()),
    endedAt: v.optional(v.number()),
    endedBy: v.optional(v.string()),
  })
    .index("by_client_key", ["clientKey"])
    .index("by_status", ["status"])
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

  // Native WebRTC signaling (SDP / ICE) between call participants.
  // senderId / receiverId are callParticipants document ids resolved and
  // validated server-side; clients never supply a raw user id.
  callSignals: defineTable({
    callId: v.id("callRooms"),
    senderId: v.string(),
    senderName: v.string(),
    receiverId: v.string(),
    type: v.union(
      v.literal("offer"),
      v.literal("answer"),
      v.literal("ice-candidate"),
      v.literal("hangup"),
      v.literal("media-update"),
      v.literal("ready"),
    ),
    payload: v.any(),
    createdAt: v.number(),
    processedAt: v.optional(v.number()),
  })
    .index("by_call_receiver", ["callId", "receiverId", "createdAt"])
    .index("by_call_sender", ["callId", "senderId", "createdAt"])
    .index("by_call_created", ["callId", "createdAt"]),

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
  })
    .index("by_slug", ["slug"])
    .index("by_owner", ["ownerId"]),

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
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_user", ["userId"])
    .index("by_workspace_user", ["workspaceId", "userId"]),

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
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_category", ["categoryId"]),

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
  })
    .index("by_channel", ["channelId"])
    .index("by_channel_created", ["channelId", "createdAt"])
    .index("by_user", ["userId"]),

  // Message reactions
  messageReactions: defineTable({
    messageId: v.id("messages"),
    userId: v.id("users"),
    emoji: v.string(),
    createdAt: v.number(),
  })
    .index("by_message", ["messageId"])
    .index("by_message_user_emoji", ["messageId", "userId", "emoji"]),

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
  })
    .index("by_conversation", ["conversationId"])
    .index("by_user", ["userId"])
    .index("by_conversation_user", ["conversationId", "userId"]),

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
  })
    .index("by_conversation", ["conversationId"])
    .index("by_conversation_created", ["conversationId", "createdAt"])
    .index("by_user", ["userId"]),

  // Voice rooms (persistent Discord-style)
  voiceRooms: defineTable({
    workspaceId: v.id("workspaces"),
    channelId: v.optional(v.id("channels")),
    name: v.string(),
    type: v.union(v.literal("persistent"), v.literal("ad-hoc")),
    maxParticipants: v.optional(v.number()),
    isPrivate: v.boolean(),
    createdBy: v.id("users"),
    webrtcRoomName: v.string(),
    createdAt: v.number(),
    endedAt: v.optional(v.number()),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_channel", ["channelId"]),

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
  })
    .index("by_voice_room", ["voiceRoomId"])
    .index("by_user", ["userId"]),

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
    webrtcRoomName: v.string(),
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
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_host", ["hostId"])
    .index("by_status", ["status"])
    .index("by_webrtc_room", ["webrtcRoomName"]),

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
  })
    .index("by_meeting", ["meetingId"])
    .index("by_user", ["userId"])
    .index("by_meeting_user", ["meetingId", "userId"]),

  // Meeting chat messages
  meetingMessages: defineTable({
    meetingId: v.id("meetings"),
    userId: v.id("users"),
    content: v.string(),
    type: v.union(v.literal("default"), v.literal("system")),
    createdAt: v.number(),
  })
    .index("by_meeting", ["meetingId"])
    .index("by_meeting_created", ["meetingId", "createdAt"]),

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
  })
    .index("by_user", ["userId"])
    .index("by_status", ["status"]),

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
      v.literal("friend_request"),
      v.literal("friend_accepted"),
    ),
    title: v.string(),
    body: v.string(),
    data: v.optional(v.any()),
    readAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_user_unread", ["userId", "readAt"])
    .index("by_user_created", ["userId", "createdAt"]),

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
  })
    .index("by_blocker", ["blockerId"])
    .index("by_blocked", ["blockedId"])
    .index("by_blocker_blocked", ["blockerId", "blockedId"]),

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
  })
    .index("by_reporter", ["reporterId"])
    .index("by_reported_user", ["reportedUserId"])
    .index("by_state", ["state"])
    .index("by_severity", ["severity"]),

  // ============ Zones ============

  // A zone is an independent space with its own slug, data and members.
  zones: defineTable({
    externalId: v.string(),
    /** Account that owns this zone; see `chatMessages.ownerKey`. */
    ownerKey: v.optional(v.string()),
    name: v.string(),
    icon: v.string(),
    iconColorClass: v.string(),
    onlineMembers: v.number(),
    messageCount: v.number(),
    description: v.string(),
    shieldOn: v.optional(v.boolean()),
    bitrate: v.optional(v.string()),
    bannerImage: v.optional(v.string()),
    voiceAllowedEmails: v.optional(v.array(v.string())),
    position: v.number(),
  })
    .index("by_external_id", ["externalId"])
    .index("by_position", ["position"]),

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

  // Inbox threads and messages (DMs and group chats)
  inboxThreads: defineTable({
    externalId: v.string(),
    /** Account that owns this thread; see `chatMessages.ownerKey`. */
    ownerKey: v.optional(v.string()),
    /** Every account allowed to read a shared DM thread (both friends). */
    participantOwnerKeys: v.optional(v.array(v.string())),
    kind: v.union(v.literal("dm"), v.literal("clan")),
    title: v.string(),
    avatar: v.optional(v.string()),
    initials: v.optional(v.string()),
    ringClass: v.optional(v.string()),
    isBot: v.optional(v.boolean()),
    botIcon: v.optional(v.string()),
    tag: v.optional(
      v.union(
        v.literal("Party Invite"),
        v.literal("@Mention"),
        v.literal("Direct"),
      ),
    ),
    tagStyleClass: v.optional(v.string()),
    category: v.union(
      v.literal("mentions"),
      v.literal("invites"),
      v.literal("direct"),
    ),
    /** The two real user rows for a 1:1 DM; used for friendship checks. */
    dmUserIds: v.optional(v.array(v.id("users"))),
    channelLabel: v.string(),
    summary: v.string(),
    lastMessageAt: v.number(),
    unreadCount: v.number(),
    muted: v.boolean(),
    members: v.array(v.object({
      /** Primary user record for this member; avatars hydrate from it live. */
      userId: v.optional(v.id("users")),
      name: v.string(),
      /** Legacy avatar snapshot; new rows resolve avatars from `users`. */
      avatar: v.optional(v.string()),
      initials: v.optional(v.string()),
      role: v.optional(v.string()),
    })),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_external_id", ["externalId"])
    .index("by_last_message", ["lastMessageAt"]),

  inboxMessages: defineTable({
    threadId: v.id("inboxThreads"),
    /** Quoted message for replies. */
    replyToMessageId: v.optional(v.id("inboxMessages")),
    attachment: v.optional(
      v.object({
        kind: v.union(
          v.literal("image"),
          v.literal("video"),
          v.literal("file"),
          v.literal("audio"),
        ),
        storageId: v.optional(v.id("_storage")),
        url: v.optional(v.string()),
        name: v.string(),
        size: v.optional(v.number()),
        mimeType: v.optional(v.string()),
        durationSec: v.optional(v.number()),
      }),
    ),
    editedAt: v.optional(v.number()),
    deletedAt: v.optional(v.number()),
    /** Author user record; live avatars hydrate from `users`. */
    authorUserId: v.optional(v.id("users")),
    authorName: v.string(),
    /** Legacy avatar snapshot; new rows resolve avatars from `users`. */
    authorAvatar: v.optional(v.string()),
    authorInitials: v.optional(v.string()),
    text: v.string(),
    kind: v.union(v.literal("text"), v.literal("system"), v.literal("call")),
    callKind: v.optional(v.union(v.literal("voice"), v.literal("video"))),
    callStatus: v.optional(v.union(v.literal("started"), v.literal("ended"), v.literal("missed"))),
    timestamp: v.string(),
    createdAt: v.number(),
  })
    .index("by_thread_created", ["threadId", "createdAt"]),

  // Chat messages (for zones)
  chatMessages: defineTable({
    externalId: v.string(),
    /**
     * Account that owns this row. Each workspace is private to its account, so
     * a brand-new account never inherits another account's history. Legacy rows
     * predate this field and are therefore invisible to every account.
     */
    ownerKey: v.optional(v.string()),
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
    reactions: v.array(v.object({
      id: v.string(),
      icon: v.string(),
      iconColorClass: v.string(),
      count: v.number(),
      reacted: v.boolean(),
    })),
    meetingCard: v.optional(v.object({
      title: v.string(),
      schedule: v.string(),
      description: v.string(),
      attending: v.number(),
    })),
    attachmentImage: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_zone_channel", ["zoneId", "channelId"])
    .index("by_created", ["createdAt"])
    .index("by_external_id", ["externalId"]),

  // Shared crews. Legacy rows (without `managed`) stay in the table for old
  // owner-scoped chat callers, but the real-time crew system ignores them.
  crews: defineTable({
    externalId: v.string(),
    /** Legacy account owner for pre-managed rows. New crews are shared. */
    ownerKey: v.optional(v.string()),
    name: v.string(),
    category: v.union(
      v.literal("esports"),
      v.literal("rpg"),
      v.literal("indie"),
    ),
    members: v.number(),
    online: v.number(),
    image: v.string(),
    joined: v.boolean(),
    description: v.optional(v.string()),
    featured: v.optional(v.boolean()),
    /** True for rows owned by the shared crew system. */
    managed: v.optional(v.boolean()),
    ownerId: v.optional(v.id("users")),
    visibility: v.optional(v.union(v.literal("public"), v.literal("private"))),
    maxMembers: v.optional(v.number()),
    allowMemberInvites: v.optional(v.boolean()),
    isDefault: v.optional(v.boolean()),
    createdAt: v.optional(v.number()),
    updatedAt: v.optional(v.number()),
  }).index("by_external_id", ["externalId"]),

  crewMembers: defineTable({
    crewExternalId: v.string(),
    userId: v.optional(v.id("users")),
    name: v.optional(v.string()),
    email: v.optional(v.string()),
    avatar: v.optional(v.string()),
    initials: v.optional(v.string()),
    role: v.optional(v.string()),
    membershipStatus: v.optional(
      v.union(v.literal("active"), v.literal("left"), v.literal("removed")),
    ),
    joinedAt: v.optional(v.number()),
    leftAt: v.optional(v.number()),
  })
    .index("by_crew", ["crewExternalId"])
    .index("by_crew_user", ["crewExternalId", "userId"])
    .index("by_user", ["userId"]),

  crewInvitations: defineTable({
    crewExternalId: v.string(),
    inviterId: v.id("users"),
    inviteeId: v.optional(v.id("users")),
    inviteCode: v.string(),
    status: v.union(
      v.literal("pending"),
      v.literal("accepted"),
      v.literal("declined"),
      v.literal("revoked"),
      v.literal("expired"),
    ),
    expiresAt: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_crew", ["crewExternalId"])
    .index("by_invitee", ["inviteeId"])
    .index("by_code", ["inviteCode"])
    .index("by_crew_invitee", ["crewExternalId", "inviteeId"]),

  crewChannels: defineTable({
    crewExternalId: v.string(),
    name: v.string(),
    type: v.union(v.literal("text"), v.literal("voice")),
    createdBy: v.id("users"),
    createdByName: v.string(),
    createdAt: v.number(),
  }).index("by_crew", ["crewExternalId"]),

  crewChannelMessages: defineTable({
    crewExternalId: v.string(),
    channelId: v.string(),
    authorId: v.id("users"),
    authorName: v.string(),
    authorAvatar: v.optional(v.string()),
    text: v.string(),
    createdAt: v.number(),
  })
    .index("by_crew", ["crewExternalId"])
    .index("by_channel_created", ["channelId", "createdAt"]),

  // One row per browser tab/session. A user is online in a crew while at
  // least one of their sessions has a fresh heartbeat. Stale rows are pruned
  // by the next heartbeat; queries ignore them even before pruning.
  crewPresenceSessions: defineTable({
    crewExternalId: v.string(),
    userId: v.id("users"),
    sessionId: v.string(),
    lastHeartbeatAt: v.number(),
    connectedAt: v.number(),
  })
    .index("by_crew", ["crewExternalId"])
    .index("by_user", ["userId"])
    .index("by_crew_user_session", ["crewExternalId", "userId", "sessionId"]),

  crewRateLimits: defineTable({
    userId: v.id("users"),
    action: v.union(v.literal("create"), v.literal("invite")),
    createdAt: v.number(),
  }).index("by_user_action_created", ["userId", "action", "createdAt"]),

  // ============ Parties (real-time voice/video rooms) ============

  // A persistent party room. `externalId` doubles as the `callRooms.clientKey`
  // of its media session, so joining a party is joining its WebRTC room and
  // signaling/membership stay validated through the existing call tables.
  partyRooms: defineTable({
    externalId: v.string(),
    name: v.string(),
    description: v.optional(v.string()),
    visibility: v.union(v.literal("public"), v.literal("private")),
    maxParticipants: v.number(),
    status: v.union(v.literal("live"), v.literal("ended")),
    hostUserId: v.id("users"),
    hostName: v.string(),
    hostEmail: v.optional(v.string()),
    hostAvatar: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
    endedAt: v.optional(v.number()),
    endedBy: v.optional(v.string()),
  })
    .index("by_external_id", ["externalId"])
    .index("by_status", ["status"])
    .index("by_host", ["hostUserId"]),

  // Party membership. `userId` is the server-resolved authority for roles and
  // moderation; the profile fields are display snapshots only.
  partyMembers: defineTable({
    partyExternalId: v.string(),
    userId: v.id("users"),
    name: v.string(),
    email: v.optional(v.string()),
    avatar: v.optional(v.string()),
    initials: v.optional(v.string()),
    role: v.union(v.literal("owner"), v.literal("admin"), v.literal("member")),
    membershipStatus: v.union(
      v.literal("active"),
      v.literal("left"),
      v.literal("removed"),
    ),
    joinedAt: v.number(),
    leftAt: v.optional(v.number()),
    /** Presence heartbeat; online while fresh (PARTY_PRESENCE_TTL_MS). */
    lastSeenAt: v.number(),
  })
    .index("by_party", ["partyExternalId"])
    .index("by_party_user", ["partyExternalId", "userId"])
    .index("by_user", ["userId"]),

  partyInvitations: defineTable({
    partyExternalId: v.string(),
    inviterId: v.id("users"),
    inviteeId: v.optional(v.id("users")),
    inviteCode: v.string(),
    status: v.union(
      v.literal("pending"),
      v.literal("accepted"),
      v.literal("declined"),
      v.literal("revoked"),
      v.literal("expired"),
    ),
    expiresAt: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_party", ["partyExternalId"])
    .index("by_invitee", ["inviteeId"])
    .index("by_code", ["inviteCode"])
    .index("by_party_invitee", ["partyExternalId", "inviteeId"]),

  // Party chat. Durable per party (survives media sessions), with edit/delete
  // authorization resolved server-side from partyMembers roles.
  partyMessages: defineTable({
    partyExternalId: v.string(),
    authorUserId: v.id("users"),
    authorName: v.string(),
    authorAvatar: v.optional(v.string()),
    authorInitials: v.optional(v.string()),
    text: v.string(),
    createdAt: v.number(),
    editedAt: v.optional(v.number()),
    deletedAt: v.optional(v.number()),
  }).index("by_party_created", ["partyExternalId", "createdAt"]),

  partyRateLimits: defineTable({
    userId: v.id("users"),
    action: v.union(
      v.literal("create"),
      v.literal("invite"),
      v.literal("message"),
    ),
    createdAt: v.number(),
  }).index("by_user_action_created", ["userId", "action", "createdAt"]),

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
  })
    .index("by_owner_created", ["ownerEmail", "createdAt"]),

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

  // Call participants (presence + media state), inserted by calls.ts
  callParticipants: defineTable({
    callRoomId: v.id("callRooms"),
    name: v.string(),
    email: v.optional(v.string()),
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
    missedAt: v.optional(v.number()),
    lastSeenAt: v.number(),
  })
    .index("by_call", ["callRoomId"])
    .index("by_call_name", ["callRoomId", "name"])
    .index("by_email", ["email"]),

  // In-call chat lines, inserted by calls.sendMessage
  callMessages: defineTable({
    callRoomId: v.id("callRooms"),
    authorName: v.string(),
    authorAvatar: v.optional(v.string()),
    text: v.string(),
    createdAt: v.number(),
  }).index("by_call_created", ["callRoomId", "createdAt"]),

  // Persistent zone voice-channel presence, written by voiceChannels.ts
  voiceChannelPresence: defineTable({
    zoneExternalId: v.string(),
    name: v.string(),
    email: v.optional(v.string()),
    avatar: v.optional(v.string()),
    status: v.union(v.literal("joined"), v.literal("left")),
    isMuted: v.boolean(),
    isDeafened: v.boolean(),
    isCameraOn: v.boolean(),
    isScreenSharing: v.boolean(),
    callClientKey: v.optional(v.string()),
    updatedAt: v.number(),
  }).index("by_zone", ["zoneExternalId"]),

  // Watch Party playback state, written by watchParty.ts
  watchParties: defineTable({
    clientKey: v.string(),
    callRoomId: v.id("callRooms"),
    hostEmail: v.optional(v.string()),
    hostName: v.string(),
    controllers: v.array(v.string()),
    sourceUrl: v.string(),
    embedUrl: v.string(),
    sourceKind: v.union(
      v.literal("youtube"),
      v.literal("vimeo"),
      v.literal("video"),
    ),
    sourceTitle: v.string(),
    isPlaying: v.boolean(),
    positionSeconds: v.number(),
    playbackRate: v.number(),
    status: v.union(v.literal("active"), v.literal("ended")),
    updatedByEmail: v.optional(v.string()),
    updatedAt: v.number(),
    endedAt: v.optional(v.number()),
  }).index("by_client_key", ["clientKey"]),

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
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_code", ["code"])
    .index("by_email", ["email"]),

  // ============ Music library (convex/music.ts) ============
  // Liked songs and personal playlists live in WryxHub's own database.
  // Track metadata comes from Jamendo and is stored as a snapshot, never
  // fabricated; audio itself is only ever streamed from Jamendo's host.

  musicLikes: defineTable({
    ownerKey: v.string(),
    id: v.string(),
    title: v.string(),
    artist: v.string(),
    artistId: v.union(v.string(), v.null()),
    album: v.union(v.string(), v.null()),
    albumId: v.union(v.string(), v.null()),
    coverImage: v.union(v.string(), v.null()),
    durationSec: v.number(),
    vibe: v.union(
      v.literal("lofi"),
      v.literal("synthwave"),
      v.literal("raid"),
      v.literal("ambient"),
    ),
    streamUrl: v.union(v.string(), v.null()),
    nonCommercial: v.boolean(),
    licenseCcurl: v.union(v.string(), v.null()),
    createdAt: v.number(),
  })
    .index("by_owner", ["ownerKey"])
    .index("by_owner_track", ["ownerKey", "id"]),

  musicPlaylists: defineTable({
    ownerKey: v.string(),
    name: v.string(),
    description: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_owner", ["ownerKey"]),

  musicPlaylistTracks: defineTable({
    ownerKey: v.string(),
    playlistId: v.id("musicPlaylists"),
    id: v.string(),
    title: v.string(),
    artist: v.string(),
    artistId: v.union(v.string(), v.null()),
    album: v.union(v.string(), v.null()),
    albumId: v.union(v.string(), v.null()),
    coverImage: v.union(v.string(), v.null()),
    durationSec: v.number(),
    vibe: v.union(
      v.literal("lofi"),
      v.literal("synthwave"),
      v.literal("raid"),
      v.literal("ambient"),
    ),
    streamUrl: v.union(v.string(), v.null()),
    nonCommercial: v.boolean(),
    licenseCcurl: v.union(v.string(), v.null()),
    position: v.number(),
    addedAt: v.number(),
  })
    .index("by_playlist", ["playlistId"])
    .index("by_playlist_position", ["playlistId", "position"])
    .index("by_owner", ["ownerKey"]),

  // Recently played tracks (per‑owner, capped at 50 entries)
  musicRecentlyPlayed: defineTable({
    ownerKey: v.string(),
    trackId: v.string(),
    playedAt: v.number(),
  }).index("by_owner", ["ownerKey"]),

  // Followed artists (per‑owner)
  musicFollowedArtists: defineTable({
    ownerKey: v.string(),
    artistId: v.string(),
    artistName: v.string(),
    updatedAt: v.number(),
  }).index("by_owner", ["ownerKey"]).index("by_artist", ["artistId"]),

  // Saved albums (per‑owner)
  musicSavedAlbums: defineTable({
    ownerKey: v.string(),
    albumId: v.string(),
    albumName: v.string(),
    artistName: v.string(),
    updatedAt: v.number(),
  }).index("by_owner", ["ownerKey"]).index("by_album", ["albumId"]),

  // Playback position sync (per‑owner, used by Party Listen Together).
  musicPlaybackState: defineTable({
    ownerKey: v.string(),
    currentTrackId: v.string(),
    currentTimeSec: v.number(),
    updatedAt: v.number(),
  }).index("by_owner", ["ownerKey"]),

  // Cached Jamendo discovery feed (public catalogue data, not user-owned).
  musicDiscoveryCache: defineTable({
    key: v.string(),
    payload: v.string(),
    generatedAt: v.number(),
    expiresAt: v.number(),
  }).index("by_key", ["key"]),
});