# WryxHub Implementation Plan

## Project Audit Summary

**Current Stack:**
- **Frontend**: React 19 + TypeScript + Vite 7 + React Router 7
- **Styling**: Tailwind CSS 4 + custom CSS (extensive design system already built)
- **Backend**: Convex (real-time database + functions + auth integration)
- **Auth**: Clerk (configured, using localStorage mock for dev)
- **File Storage**: Filebase/S3 via @aws-sdk
- **Email**: Resend via @convex-dev/resend

**Existing Features:**
1. ✅ Landing Page - Complete with Hero, Statement, Split, Features, Closing, Footer
2. ✅ Public Pages - Product, Pricing, About, Contact, Join, Create, FilebaseDemo
3. ✅ Auth System - localStorage accounts created on the device (no shipped credentials) with session management
4. ✅ Admin Console - Full admin panel (Overview, Members, Rooms, Moderation, Settings)
5. ✅ Convex Backend - Schema with users, members, rooms, reports, settings, activities, filebaseFiles
6. ✅ Theme System - Light/dark with CSS variables, persisted, no flash
7. ✅ Design System - Comprehensive CSS with custom components, responsive, animations

**Missing Core Features (from requirements):**
- Main App Dashboard (communication workspace)
- Real-time Messaging (DMs, channels, threads, reactions, attachments)
- Voice Calling (1:1, groups, persistent voice rooms)
- Video Calling/Meetings (lobby, grid, active speaker, chat, reactions)
- Camera Switching (desktop enumeration, mobile flip)
- Screen Sharing (display/window/tab, audio capture)
- Scheduling & Notifications (calendar, reminders, in-app notifications)
- Workspaces/Communities (create, invite, roles, permissions, discovery)
- LiveKit/Media Infrastructure integration

---

## Phase 1: Foundation & Architecture (Week 1)

### 1.1 Extend Convex Schema for Communication Features

**File: `convex/schema.ts`** - Add new tables:

```typescript
// Workspaces/Communities
workspaces: defineTable({
  name: v.string(),
  slug: v.string(), // unique, for URLs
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

// Channel categories
channelCategories: defineTable({
  workspaceId: v.id("workspaces"),
  name: v.string(),
  position: v.number(),
  createdAt: v.number(),
}).index("by_workspace", ["workspaceId"]),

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
  name: v.optional(v.string()), // for group DMs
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

// DM messages (separate from channel messages for permissions)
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
  channelId: v.optional(v.id("channels")), // linked to voice channel
  name: v.string(),
  type: v.union(v.literal("persistent"), v.literal("ad-hoc")),
  maxParticipants: v.optional(v.number()),
  isPrivate: v.boolean(),
  createdBy: v.id("users"),
  livekitRoomName: v.string(), // for LiveKit integration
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
  volume: v.number(), // 0-100 per-user volume
}).index("by_voice_room", ["voiceRoomId"]).index("by_user", ["userId"]),

// Meetings (scheduled and instant)
meetings: defineTable({
  workspaceId: v.optional(v.id("workspaces")), // null for personal meetings
  channelId: v.optional(v.id("channels")), // linked to channel
  conversationId: v.optional(v.id("conversations")), // linked to DM
  title: v.string(),
  description: v.optional(v.string()),
  hostId: v.id("users"),
  scheduledStart: v.optional(v.number()), // null = instant meeting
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
  data: v.optional(v.any()), // flexible payload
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

// Reports (enhanced)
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
```

### 1.2 Add LiveKit Integration

**New dependency:** `@livekit/server-sdk`, `livekit-client`

**File: `convex/livekit.ts`** - LiveKit token generation:

```typescript
"use node";
import { action } from "./_generated/server";
import { v } from "convex/values";
import { AccessToken } from "livekit-server-sdk";

const LIVEKIT_API_KEY = process.env.LIVEKIT_API_KEY!;
const LIVEKIT_API_SECRET = process.env.LIVEKIT_API_SECRET!;
const LIVEKIT_URL = process.env.LIVEKIT_URL!;

export const createLiveKitToken = action({
  args: {
    roomName: v.string(),
    participantName: v.string(),
    participantIdentity: v.string(),
    permissions: v.object({
      canPublish: v.boolean(),
      canSubscribe: v.boolean(),
      canPublishData: v.boolean(),
      canUpdateOwnMetadata: v.boolean(),
      hidden: v.boolean(),
      recorder: v.boolean(),
    }),
  },
  handler: async (_ctx, args) => {
    const at = new AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET, {
      identity: args.participantIdentity,
      name: args.participantName,
      ttl: "6h",
    });

    at.addGrant({
      room: args.roomName,
      roomJoin: true,
      canPublish: args.permissions.canPublish,
      canSubscribe: args.permissions.canSubscribe,
      canPublishData: args.permissions.canPublishData,
      canUpdateOwnMetadata: args.permissions.canUpdateOwnMetadata,
      hidden: args.permissions.hidden,
      recorder: args.permissions.recorder,
    });

    return {
      token: await at.toJwt(),
      url: LIVEKIT_URL,
    };
  },
});

export const createLiveKitRoom = action({
  args: {
    roomName: v.string(),
    emptyTimeout: v.optional(v.number()), // seconds
    maxParticipants: v.optional(v.number()),
  },
  handler: async (_ctx, args) => {
    // Room creation is implicit in LiveKit when first participant joins
    // This action can be used for pre-warming or validation
    return { roomName: args.roomName };
  },
});

export const deleteLiveKitRoom = action({
  args: { roomName: v.string() },
  handler: async (_ctx, args) => {
    // Use LiveKit REST API to delete room
    const response = await fetch(`${LIVEKIT_URL}/twirp/livekit.RoomService/DeleteRoom`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${LIVEKIT_API_KEY}:${LIVEKIT_API_SECRET}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ room: args.roomName }),
    });
    if (!response.ok) throw new Error("Failed to delete LiveKit room");
    return true;
  },
});
```

### 1.3 Add Convex Functions for Communication Features

**Files to create:**
- `convex/workspaces.ts` - Workspace CRUD, members, invitations
- `convex/channels.ts` - Channel CRUD, categories, permissions
- `convex/messages.ts` - Message CRUD, reactions, threads, search
- `convex/conversations.ts` - DM conversations, participants
- `convex/voiceRooms.ts` - Voice room management, participants
- `convex/meetings.ts` - Meeting CRUD, participants, chat
- `convex/presence.ts` - User presence, status updates
- `convex/notifications.ts` - Notification CRUD, push subscriptions
- `convex/userSettings.ts` - User preferences, devices
- `convex/moderation.ts` - Reports, blocks, admin actions

---

## Phase 2: Authentication & User Profiles (Week 1-2)

### 2.1 Complete Clerk Integration

**Files to update:**
- `convex/auth.config.ts` - Add proper Clerk domain
- `src/lib/auth.ts` - Already has Clerk integration
- `src/main.tsx` - Already conditionally uses Clerk/Convex providers
- Add `.env.local` template with required variables

### 2.2 User Profile System

**New components:**
- `src/components/UserAvatar.tsx` - Avatar with fallback initials, status indicator
- `src/components/UserPopover.tsx` - Profile card on hover/click
- `src/pages/Profile.tsx` - User profile page
- `src/pages/Settings.tsx` - Account settings (theme, notifications, privacy, devices)

**Convex functions:**
- `convex/users.ts` - Sync Clerk users, profile management

### 2.3 Session & Auth Guards

**Files to update:**
- `src/lib/auth.ts` - Add `useRequireAuth` hook for protected routes
- `src/App.tsx` - Add protected route wrapper for app dashboard

---

## Phase 3: Main App Dashboard (Week 2-3)

### 3.1 Dashboard Layout

**New components:**
- `src/components/app/DashboardLayout.tsx` - Main layout with sidebar, content, right panel
- `src/components/app/Sidebar.tsx` - Collapsible navigation (Home, Messages, Workspaces, Discover, Meetings, Calendar, Settings)
- `src/components/app/ChannelSidebar.tsx` - Workspace channels list with categories
- `src/components/app/RightPanel.tsx` - Members, activity, search
- `src/components/app/BottomBar.tsx` - User profile, presence, device shortcuts, settings

**Responsive behavior:**
- Desktop: Full multi-panel layout
- Tablet: Collapsible sidebars, overlay panels
- Mobile: Bottom navigation, full-screen views, slide-out panels

### 3.2 Dashboard Pages

**New pages:**
- `src/pages/app/DashboardHome.tsx` - Recent conversations, active rooms, upcoming meetings
- `src/pages/app/Messages.tsx` - DM list, group conversations
- `src/pages/app/Workspaces.tsx` - Workspace list, create/join
- `src/pages/app/WorkspaceView.tsx` - Individual workspace with channels
- `src/pages/app/Discover.tsx` - Public community discovery
- `src/pages/app/Meetings.tsx` - Meeting list, calendar view
- `src/pages/app/Calendar.tsx` - Full calendar with scheduling
- `src/pages/app/Settings.tsx` - App settings

### 3.3 State Management

**New hooks:**
- `src/hooks/useWorkspaces.ts` - Workspace list, current workspace
- `src/hooks/useChannels.ts` - Channel list, current channel
- `src/hooks/useMessages.ts` - Message subscription, optimistic updates
- `src/hooks/usePresence.ts` - Real-time presence

---

## Phase 4: Real-Time Messaging (Week 3-4)

### 4.1 Channel Messaging

**Components:**
- `src/components/chat/MessageList.tsx` - Virtualized message list
- `src/components/chat/Message.tsx` - Individual message with avatar, content, reactions, actions
- `src/components/chat/MessageInput.tsx` - Composer with attachments, emoji, mentions
- `src/components/chat/ThreadView.tsx` - Thread/replies panel
- `src/components/chat/MessageReactions.tsx` - Emoji picker, reaction display

**Features:**
- Real-time delivery via Convex subscriptions
- Optimistic sends with retry on failure
- Replies/threads with unread counts
- Message editing/deletion
- Emoji reactions (native + custom)
- Mentions (@user, @here, @channel)
- Image/file attachments with previews
- Typing indicators
- Read receipts (configurable)
- Pin/unpin messages
- Message search
- Virtualized history (infinite scroll)

### 4.2 Direct Messages

**Components:**
- `src/components/chat/DMList.tsx` - Conversation list with unread badges
- `src/components/chat/DMView.tsx` - DM conversation view

### 4.3 Message Search

**Components:**
- `src/components/chat/MessageSearch.tsx` - Search modal with filters
- Convex function for full-text search (or use Convex search component)

---

## Phase 5: Voice Calling & Persistent Voice Rooms (Week 4-5)

### 5.1 LiveKit Client Setup

**New files:**
- `src/lib/livekit.ts` - LiveKit client wrapper, room connection management
- `src/hooks/useLiveKitRoom.ts` - Room connection hook with event handlers
- `src/hooks/useMediaDevices.ts` - Device enumeration, selection, testing

### 5.2 Voice Room Components

**Components:**
- `src/components/voice/VoiceRoom.tsx` - Persistent voice room UI
- `src/components/voice/VoiceRoomParticipant.tsx` - Participant with avatar, speaking indicator, volume, mute/deafen
- `src/components/voice/VoiceRoomControls.tsx` - Mute, deafen, disconnect, settings
- `src/components/voice/VoiceRoomList.tsx` - List of voice rooms in workspace
- `src/components/voice/IncomingCallToast.tsx` - Incoming call notification

### 5.3 Voice Features

- Join/leave voice room (persistent)
- 1:1 and group voice calls (ad-hoc)
- Incoming call notification (toast + sound)
- Accept/reject call
- Missed call history
- Mute/unmute microphone
- Deafen/undeafen
- Microphone selection (with live input meter)
- Speaker/output selection
- Push-to-talk (configurable keybind)
- Voice activity detection (auto-mute when silent)
- Active speaker indicator (visual ring)
- Per-participant volume control
- Connection quality indicator
- Private voice rooms (host approval)
- Host controls: mute others, remove, move, disconnect

### 5.4 Media Device Management

**Components:**
- `src/components/settings/DeviceSettings.tsx` - Camera, microphone, speaker selectors with live preview/test
- Camera flip control (mobile)
- Mirror self-view toggle
- Noise suppression, echo cancellation toggles
- Video quality selector

---

## Phase 6: Video Meetings (Week 5-7)

### 6.1 Meeting Components

**Components:**
- `src/components/meeting/MeetingView.tsx` - Main meeting interface
- `src/components/meeting/PrejoinLobby.tsx` - Device preview, settings before join
- `src/components/meeting/ParticipantGrid.tsx` - Responsive video grid (gallery/speaker layouts)
- `src/components/meeting/ParticipantTile.tsx` - Video tile with name, status, pin, volume
- `src/components/meeting/MeetingControls.tsx` - Bottom bar: mic, cam, cam-switch, screen-share, participants, chat, reactions, more, leave
- `src/components/meeting/SidePanel.tsx` - Participants list + meeting chat (tabbed)
- `src/components/meeting/MeetingHeader.tsx` - Meeting name, ID, duration, connection state
- `src/components/meeting/MeetingInvite.tsx` - Invite dialog with link copy, email

### 6.2 Meeting Features

**Pre-join:**
- Camera/microphone preview
- Device selection
- Join with audio/video toggles
- Meeting link/code entry

**In-meeting:**
- Gallery layout (responsive grid)
- Active speaker layout (large + thumbnails)
- Pin participant
- In-meeting chat (with mentions, reactions)
- Participant list (with roles, hand raise, mute status)
- Raise/lower hand
- Emoji reactions (floating over video)
- Meeting name, ID, duration timer
- Connection quality indicator (per participant)
- Leave meeting / End for all

**Host/Moderator controls:**
- Waiting room (admit/deny)
- Lock/unlock meeting
- Mute participant / Mute all
- Remove participant
- Screen share permissions
- Co-host assignment
- End meeting for everyone

### 6.3 Meeting Layout (per requirements)

```
┌─────────────────────────────────────────────────────┐
│ Top: Meeting name, ID, duration, connection state   │
├─────────────────────────────────────────────────────┤
│                                                     │
│  Center: Participant video grid                     │
│          OR shared screen (presenter view)          │
│                                                     │
├─────────────────────┬───────────────────────────────┤
│                     │ Side Panel:                   │
│                     │ [Participants] [Chat]         │
│                     │                               │
│                     │                               │
├─────────────────────┴───────────────────────────────┤
│ Bottom: [Mic] [Cam] [Cam Switch] [Screen Share]     │
│         [Participants] [Chat] [Reactions] [More]    │
│         [Leave / End]                               │
└─────────────────────────────────────────────────────┘
```

---

## Phase 7: Camera Switching (Week 6-7)

### 7.1 Camera Selection Logic

**File: `src/hooks/useCamera.ts`**

```typescript
export function useCamera() {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<"user" | "environment" | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSwitching, setIsSwitching] = useState(false);

  // Enumerate cameras after permission granted
  const refreshDevices = async () => {
    const allDevices = await navigator.mediaDevices.enumerateDevices();
    const cameras = allDevices.filter(d => d.kind === "videoinput");
    setDevices(cameras);
    
    // Auto-select first camera if none selected
    if (cameras.length > 0 && !selectedDeviceId) {
      setSelectedDeviceId(cameras[0].deviceId);
    }
  };

  // Start camera with specific deviceId or facingMode
  const startCamera = async (options?: { deviceId?: string; facingMode?: "user" | "environment" }) => {
    setError(null);
    try {
      const constraints: MediaStreamConstraints = {
        video: options?.deviceId 
          ? { deviceId: { exact: options.deviceId } }
          : options?.facingMode 
            ? { facingMode: { exact: options.facingMode } }
            : true,
        audio: false,
      };
      
      const newStream = await navigator.mediaDevices.getUserMedia(constraints);
      if (stream) stream.getTracks().forEach(t => t.stop());
      setStream(newStream);
      
      // Update selected device
      const track = newStream.getVideoTracks()[0];
      const settings = track.getSettings();
      if (settings.deviceId) setSelectedDeviceId(settings.deviceId);
      
      await refreshDevices();
      return newStream;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start camera");
      throw err;
    }
  };

  // Switch camera during active call (replace track)
  const switchCamera = async (newDeviceId?: string, newFacingMode?: "user" | "environment") => {
    if (!stream || isSwitching) return;
    setIsSwitching(true);
    setError(null);
    
    try {
      const constraints: MediaTrackConstraints = newDeviceId
        ? { deviceId: { exact: newDeviceId } }
        : newFacingMode
          ? { facingMode: { exact: newFacingMode } }
          : {};
      
      const newTrack = await navigator.mediaDevices.getUserMedia({
        video: constraints,
        audio: false,
      }).then(s => s.getVideoTracks()[0]);
      
      // Replace track in all senders (LiveKit room, local preview)
      const oldTrack = stream.getVideoTracks()[0];
      
      // Update local stream
      stream.removeTrack(oldTrack);
      stream.addTrack(newTrack);
      oldTrack.stop();
      
      // Update LiveKit publication if in room
      // (handled by LiveKit hook)
      
      const settings = newTrack.getSettings();
      if (settings.deviceId) setSelectedDeviceId(settings.deviceId);
      
      await refreshDevices();
      return newTrack;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to switch camera");
      // Try to restore previous camera
      if (selectedDeviceId) {
        await startCamera({ deviceId: selectedDeviceId });
      }
      throw err;
    } finally {
      setIsSwitching(false);
    }
  };

  // Mobile flip camera (front/back)
  const flipCamera = async () => {
    const currentFacing = stream?.getVideoTracks()[0].getSettings().facingMode;
    const newFacing = currentFacing === "user" ? "environment" : "user";
    
    // Check if device supports the other facing mode
    const hasOtherFacing = devices.some(d => {
      // We can't know facingMode without getting user media, 
      // but we can try and catch the error
      return true; // Will fail gracefully if not supported
    });
    
    if (!hasOtherFacing) {
      setError("This device doesn't support camera switching");
      return;
    }
    
    await switchCamera(undefined, newFacing);
  };

  // Listen for device changes
  useEffect(() => {
    const handleChange = () => refreshDevices();
    navigator.mediaDevices.addEventListener("devicechange", handleChange);
    return () => navigator.mediaDevices.removeEventListener("devicechange", handleChange);
  }, []);

  // Initialize on mount
  useEffect(() => {
    navigator.mediaDevices.getUserMedia({ video: true, audio: false })
      .then(s => {
        s.getTracks().forEach(t => t.stop()); // Just to trigger permission
        return refreshDevices();
      })
      .catch(() => {}); // Permission denied, will handle later
  }, []);

  return {
    devices,
    selectedDeviceId,
    facingMode,
    stream,
    error,
    isSwitching,
    startCamera,
    switchCamera,
    flipCamera,
    refreshDevices,
  };
}
```

### 7.2 Camera Switch UI

**Components:**
- `src/components/meeting/CameraSwitchButton.tsx` - Desktop: dropdown with camera list; Mobile: flip button
- `src/components/settings/CameraSelector.tsx` - Full device selector with preview

**Behavior:**
- Desktop: Enumerate devices → dropdown with labels → click to switch
- Mobile: Prominent flip button → toggles front/back → graceful fallback if unsupported
- During call: Replace track without interrupting audio
- Update local preview immediately
- Listen for device changes (plug/unplug)

---

## Phase 8: Screen Sharing (Week 7)

### 8.1 Screen Share Logic

**File: `src/hooks/useScreenShare.ts`**

```typescript
export function useScreenShare() {
  const [isSharing, setIsSharing] = useState(false);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [shareType, setShareType] = useState<"screen" | "window" | "tab" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const startSharing = async (type: "screen" | "window" | "tab" = "screen") => {
    if (isSharing) return;
    setError(null);
    
    try {
      const constraints: DisplayMediaStreamOptions = {
        video: {
          displaySurface: type === "screen" ? "monitor" : type,
        },
        audio: type === "tab" ? true : false, // Tab audio only for tab sharing
        preferCurrentTab: type === "tab",
        selfBrowserSurface: "exclude",
        systemAudio: type !== "tab" ? "include" : "exclude",
      };

      const stream = await navigator.mediaDevices.getDisplayMedia(constraints);
      
      // Handle user clicking "Stop Sharing" in browser UI
      stream.getVideoTracks()[0].addEventListener("ended", () => {
        stopSharing();
      });

      setScreenStream(stream);
      setShareType(type);
      setIsSharing(true);
      
      // Publish to LiveKit (handled by meeting hook)
      return stream;
    } catch (err) {
      if (err instanceof Error && err.name === "NotAllowedError") {
        setError("Screen sharing permission denied");
      } else {
        setError(err instanceof Error ? err.message : "Failed to start screen sharing");
      }
      throw err;
    }
  };

  const stopSharing = async () => {
    if (!isSharing) return;
    
    if (screenStream) {
      screenStream.getTracks().forEach(t => t.stop());
      setScreenStream(null);
    }
    
    setIsSharing(false);
    setShareType(null);
    
    // Unpublish from LiveKit (handled by meeting hook)
  };

  const switchShareType = async (newType: "screen" | "window" | "tab") => {
    if (!isSharing) return;
    await stopSharing();
    await startSharing(newType);
  };

  return {
    isSharing,
    screenStream,
    shareType,
    error,
    startSharing,
    stopSharing,
    switchShareType,
  };
}
```

### 8.2 Screen Share UI

**Components:**
- `src/components/meeting/ScreenShareButton.tsx` - Dropdown: Entire Screen / Window / Browser Tab
- `src/components/meeting/ScreenSharePreview.tsx` - Preview of shared content
- `src/components/meeting/PresenterView.tsx` - Shared screen with participant thumbnails

**Features:**
- Start/stop sharing
- Three capture sources (monitor, window, tab)
- Tab audio capture when sharing tab
- System audio capture when sharing screen/window
- Detect browser stop-sharing event
- Allow camera to remain active while presenting
- Presenter indicator (red dot on participant)
- Host-controlled permissions

---

## Phase 9: Scheduling & Notifications (Week 8)

### 9.1 Meeting Scheduling

**Components:**
- `src/components/meeting/ScheduleMeetingDialog.tsx` - Title, description, date/time, duration, recurrence, invitees
- `src/pages/app/Calendar.tsx` - Full calendar view (month/week/day)
- `src/components/app/UpcomingMeetings.tsx` - List in dashboard sidebar

**Convex functions:**
- `convex/scheduling.ts` - Create meeting, recurring meetings (RRULE), invite participants, reminders

### 9.2 Notifications System

**Components:**
- `src/components/NotificationsPanel.tsx` - Notification center (bell icon)
- `src/components/NotificationToast.tsx` - In-app toast notifications
- `src/hooks/useNotifications.ts` - Real-time notification subscription

**Features:**
- In-app notifications for messages, mentions, calls, invites, reminders
- Push notifications (Web Push API)
- Email notifications (via Resend)
- Notification preferences per workspace and global
- Mute/snooze controls
- Read/unread state

---

## Phase 10: Workspaces & Communities (Week 8-9)

### 10.1 Workspace Management

**Components:**
- `src/pages/app/CreateWorkspace.tsx` - Creation wizard (name, description, public/private, image)
- `src/pages/app/WorkspaceSettings.tsx` - General, members, roles, channels, permissions, delete
- `src/components/workspace/WorkspaceSwitcher.tsx` - Quick switch between workspaces
- `src/components/workspace/InviteMembers.tsx` - Invite via email, link, code
- `src/pages/app/JoinWorkspace.tsx` - Join via invite link/code

**Features:**
- Create/edit/delete workspaces
- Public/private communities
- Invite links (with expiration, max uses, role assignment)
- Join/leave workflows
- Member list with presence
- Custom roles and permissions
- Owner/Admin/Moderator/Member/Guest capabilities
- Community discovery (public workspaces)
- Ban, kick, timeout, report workflows
- Moderation audit log

### 10.2 Channel Management

**Components:**
- `src/components/workspace/ChannelList.tsx` - Categorized, draggable channel list
- `src/components/workspace/ChannelSettings.tsx` - Name, description, type, permissions, notifications
- `src/components/workspace/CreateChannelDialog.tsx` - Create text/voice/announcement/forum channel

---

## Phase 11: Polish & Production Readiness (Week 9-10)

### 11.1 Responsive & Accessibility

- Mobile-first responsive for all new components
- Keyboard navigation for all interactive elements
- ARIA labels and roles
- Focus management (trapping in modals, restoring on close)
- Reduced motion support
- High contrast support
- Screen reader testing

### 11.2 Loading, Empty, Error States

Every major screen must have:
- Skeleton loaders
- Empty states with actionable CTAs
- Permission denied states
- Device unavailable states
- Network disconnected / reconnecting
- Upload/message failure with retry
- Meeting ended / unauthorized access

### 11.3 Testing

**Unit/Integration:**
- Convex function tests
- Hook tests (React Testing Library)
- Component tests

**E2E (Playwright):**
- Auth flow
- Workspace creation
- Messaging (send, receive, react, reply)
- Voice room join/leave
- Video meeting join, camera switch, screen share
- Scheduling
- Notifications

**Real Device Testing:**
- Camera switching (desktop + mobile)
- Screen sharing (Chrome, Firefox, Safari)
- Audio/video quality
- Reconnection handling

### 11.4 Performance

- Code-split routes (React.lazy + Suspense)
- Virtualized lists (react-window)
- Image optimization
- Bundle analysis
- Convex query optimization (indexes, pagination)

### 11.5 Security Review

- All Convex functions validate auth + permissions
- Rate limiting on sensitive endpoints
- File upload validation (type, size)
- No secrets in client code
- CORS/Content Security Policy

---

## File Structure After Implementation

```
src/
├── components/
│   ├── ui/                    # Existing shadcn-style primitives
│   ├── app/                   # NEW: App dashboard components
│   │   ├── DashboardLayout.tsx
│   │   ├── Sidebar.tsx
│   │   ├── ChannelSidebar.tsx
│   │   ├── RightPanel.tsx
│   │   ├── BottomBar.tsx
│   │   └── MobileNav.tsx
│   ├── chat/                  # NEW: Messaging components
│   │   ├── MessageList.tsx
│   │   ├── Message.tsx
│   │   ├── MessageInput.tsx
│   │   ├── ThreadView.tsx
│   │   ├── MessageReactions.tsx
│   │   ├── DMList.tsx
│   │   ├── DMView.tsx
│   │   └── MessageSearch.tsx
│   ├── voice/                 # NEW: Voice room components
│   │   ├── VoiceRoom.tsx
│   │   ├── VoiceRoomParticipant.tsx
│   │   ├── VoiceRoomControls.tsx
│   │   ├── VoiceRoomList.tsx
│   │   └── IncomingCallToast.tsx
│   ├── meeting/               # NEW: Meeting components
│   │   ├── MeetingView.tsx
│   │   ├── PrejoinLobby.tsx
│   │   ├── ParticipantGrid.tsx
│   │   ├── ParticipantTile.tsx
│   │   ├── MeetingControls.tsx
│   │   ├── SidePanel.tsx
│   │   ├── MeetingHeader.tsx
│   │   ├── MeetingInvite.tsx
│   │   ├── CameraSwitchButton.tsx
│   │   ├── ScreenShareButton.tsx
│   │   ├── ScreenSharePreview.tsx
│   │   └── PresenterView.tsx
│   ├── workspace/             # NEW: Workspace components
│   │   ├── WorkspaceSwitcher.tsx
│   │   ├── InviteMembers.tsx
│   │   ├── ChannelList.tsx
│   │   ├── ChannelSettings.tsx
│   │   └── CreateChannelDialog.tsx
│   ├── settings/              # NEW: Settings components
│   │   ├── DeviceSettings.tsx
│   │   ├── CameraSelector.tsx
│   │   └── NotificationSettings.tsx
│   ├── UserAvatar.tsx
│   ├── UserPopover.tsx
│   ├── ThemeToggle.tsx
│   └── ...existing
├── pages/
│   ├── app/                   # NEW: App dashboard pages
│   │   ├── DashboardHome.tsx
│   │   ├── Messages.tsx
│   │   ├── Workspaces.tsx
│   │   ├── WorkspaceView.tsx
│   │   ├── Discover.tsx
│   │   ├── Meetings.tsx
│   │   ├── Calendar.tsx
│   │   ├── Settings.tsx
│   │   ├── Profile.tsx
│   │   ├── CreateWorkspace.tsx
│   │   ├── WorkspaceSettings.tsx
│   │   └── JoinWorkspace.tsx
│   └── ...existing public pages
├── hooks/                     # NEW: Custom hooks
│   ├── useWorkspaces.ts
│   ├── useChannels.ts
│   ├── useMessages.ts
│   ├── usePresence.ts
│   ├── useLiveKitRoom.ts
│   ├── useMediaDevices.ts
│   ├── useCamera.ts
│   ├── useScreenShare.ts
│   ├── useNotifications.ts
│   └── useAuth.ts
├── lib/
│   ├── livekit.ts             # NEW: LiveKit client wrapper
│   ├── convex.ts
│   ├── auth.ts
│   ├── theme.ts
│   ├── session.ts
│   └── adminData.ts
├── convex/                    # Extended backend
│   ├── schema.ts              # Extended with new tables
│   ├── workspaces.ts          # NEW
│   ├── channels.ts            # NEW
│   ├── messages.ts            # NEW
│   ├── conversations.ts       # NEW
│   ├── voiceRooms.ts          # NEW
│   ├── meetings.ts            # NEW
│   ├── presence.ts            # NEW
│   ├── notifications.ts       # NEW
│   ├── userSettings.ts        # NEW
│   ├── users.ts               # NEW
│   ├── scheduling.ts          # NEW
│   ├── livekit.ts             # NEW: Token generation
│   ├── moderation.ts          # NEW
│   ├── filebase.ts
│   ├── emails.ts
│   ├── workspace.ts           # Existing admin functions
│   └── admin.ts               # Existing admin functions
└── ...config files
```

---

## Environment Variables Required

```bash
# Convex
VITE_CONVEX_URL=https://your-deployment.convex.cloud
CONVEX_DEPLOY_KEY=your-deploy-key

# Clerk
VITE_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...
CLERK_WEBHOOK_SECRET=whsec_...

# LiveKit
LIVEKIT_API_KEY=API...
LIVEKIT_API_SECRET=...
LIVEKIT_URL=wss://your-project.livekit.cloud

# Filebase/S3
FILEBASE_ACCESS_KEY=...
FILEBASE_SECRET_KEY=...
FILEBASE_BUCKET=...

# Resend (Email)
RESEND_API_KEY=re_...

# Web Push (Notifications)
VAPID_PUBLIC_KEY=...
VAPID_PRIVATE_KEY=...
VAPID_SUBJECT=mailto:admin@wryxhub.com
```

---

## Dependencies to Add

```json
{
  "dependencies": {
    "livekit-client": "^2.x",
    "@livekit/server-sdk": "^2.x",
    "@livekit/components-react": "^2.x",
    "react-window": "^1.8.x",
    "date-fns": "^3.x",
    "rrule": "^2.8.x",
    "web-push": "^3.6.x",
    "zod": "^3.22.x"
  },
  "devDependencies": {
    "@types/react-window": "^1.8.x",
    "@types/rrule": "^2.6.x",
    "playwright": "^1.42.x"
  }
}
```

---

## Phase Checklist

### Phase 1: Foundation ✓
- [ ] Extended Convex schema
- [ ] LiveKit integration (server + client)
- [ ] Core Convex functions for all domains

### Phase 2: Auth & Profiles
- [ ] Clerk production config
- [ ] User profile page
- [ ] Settings page (theme, notifications, privacy, devices)
- [ ] Auth guards for app routes

### Phase 3: Dashboard
- [ ] DashboardLayout with responsive sidebars
- [ ] Navigation (Home, Messages, Workspaces, Discover, Meetings, Calendar, Settings)
- [ ] Channel sidebar with categories
- [ ] Right panel (members, activity)
- [ ] Bottom bar (presence, devices, settings)
- [ ] Dashboard home (recent, active, upcoming)
- [ ] Messages page (DMs, groups)
- [ ] Workspaces page (list, create, join)
- [ ] Workspace view (channels)
- [ ] Discover page
- [ ] Meetings page
- [ ] Calendar page
- [ ] Settings page

### Phase 4: Messaging
- [ ] Channel messaging (real-time, optimistic)
- [ ] Message components (avatar, content, reactions, actions)
- [ ] Message input (attachments, emoji, mentions)
- [ ] Threads/replies
- [ ] Message editing/deletion
- [ ] Emoji reactions
- [ ] Mentions
- [ ] File/image attachments
- [ ] Typing indicators
- [ ] Read receipts
- [ ] Pin messages
- [ ] Search
- [ ] Virtualized history
- [ ] DM conversations

### Phase 5: Voice
- [ ] LiveKit client setup
- [ ] Voice room UI (persistent)
- [ ] Participant tiles (speaking indicator, volume, mute/deafen)
- [ ] Voice controls (mute, deafen, disconnect, settings)
- [ ] Incoming call notification
- [ ] 1:1 and group calls
- [ ] Device selection (mic, speaker)
- [ ] Push-to-talk
- [ ] VAD (voice activity detection)
- [ ] Active speaker indicator
- [ ] Per-participant volume
- [ ] Connection quality
- [ ] Host controls

### Phase 6: Video Meetings
- [ ] Pre-join lobby
- [ ] Participant grid (gallery/speaker)
- [ ] Meeting controls (mic, cam, switch, share, participants, chat, reactions, leave)
- [ ] Side panel (participants + chat)
- [ ] Meeting header (name, ID, duration, connection)
- [ ] Host controls (waiting room, lock, mute all, remove, co-host)
- [ ] In-meeting chat
- [ ] Raise hand
- [ ] Emoji reactions
- [ ] Meeting invite

### Phase 7: Camera Switching
- [ ] Camera enumeration hook
- [ ] Desktop: dropdown selector with labels
- [ ] Mobile: flip button (front/back)
- [ ] Track replacement during active call
- [ ] Live preview update
- [ ] Device change listener
- [ ] Error handling + fallback

### Phase 8: Screen Sharing
- [ ] Screen share hook (monitor/window/tab)
- [ ] Source selector dropdown
- [ ] Tab audio capture
- [ ] System audio capture
- [ ] Browser stop-share detection
- [ ] Camera + screen share simultaneously
- [ ] Presenter view with thumbnails
- [ ] Host permissions

### Phase 9: Scheduling & Notifications
- [ ] Schedule meeting dialog
- [ ] Calendar view
- [ ] Recurring meetings (RRULE)
- [ ] Meeting reminders
- [ ] In-app notification center
- [ ] Toast notifications
- [ ] Push notifications (Web Push)
- [ ] Email notifications
- [ ] Notification preferences

### Phase 10: Workspaces
- [ ] Create workspace wizard
- [ ] Workspace settings
- [ ] Invite members (email, link, code)
- [ ] Join via invite
- [ ] Member management
- [ ] Roles & permissions
- [ ] Public discovery
- [ ] Moderation tools (ban, kick, timeout)
- [ ] Audit log

### Phase 11: Polish
- [ ] Mobile responsive for all views
- [ ] Accessibility (keyboard, ARIA, focus, reduced motion)
- [ ] Loading/empty/error states for all screens
- [ ] Unit/integration tests
- [ ] E2E tests (Playwright)
- [ ] Real device testing (camera, screen share, audio)
- [ ] Performance optimization
- [ ] Security audit
- [ ] Documentation

---

## Risk Mitigation

| Risk | Mitigation |
|------|------------|
| LiveKit integration complexity | Start with simple 1:1 call, iterate to groups/meetings |
| Camera switching on mobile Safari | Test early, provide graceful fallback (single camera) |
| Screen share audio capture inconsistency | Document browser support, disable unsupported options |
| Convex real-time at scale | Use pagination, indexes, optimize queries |
| Web Push browser support | Fallback to in-app + email notifications |
| Mobile video performance | Adaptive bitrate, simulcast, limit participants on mobile |

---

## Success Criteria

1. **Functional**: All features from requirements work end-to-end
2. **Visual**: Matches WryxHub design system (light/dark, gradients, spacing, animations)
3. **Responsive**: Works on desktop, tablet, mobile
4. **Accessible**: WCAG 2.1 AA compliance
5. **Performant**: <3s initial load, 60fps interactions, <100ms Convex latency
6. **Secure**: Server-side authz, no client secrets, rate limited
7. **Tested**: Unit, integration, E2E, real device coverage
8. **Documented**: Setup guide, architecture decisions, API reference