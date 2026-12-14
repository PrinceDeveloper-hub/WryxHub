import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

// Inbox = direct messages + created groups ("Clan" in the UI).
// Every field here maps 1:1 to InboxMessage in src/types.ts.

const memberValidator = v.object({
  name: v.string(),
  avatar: v.optional(v.string()),
  initials: v.optional(v.string()),
  role: v.optional(v.string()),
});

const seedMessageValidator = v.object({
  authorName: v.string(),
  authorAvatar: v.optional(v.string()),
  authorInitials: v.optional(v.string()),
  text: v.string(),
  timestamp: v.string(),
  kind: v.optional(
    v.union(v.literal("text"), v.literal("system"), v.literal("call")),
  ),
  callKind: v.optional(v.union(v.literal("voice"), v.literal("video"))),
  callStatus: v.optional(
    v.union(v.literal("started"), v.literal("ended"), v.literal("missed")),
  ),
});

const seedThreadValidator = v.object({
  externalId: v.string(),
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
  channelLabel: v.string(),
  summary: v.string(),
  unreadCount: v.optional(v.number()),
  muted: v.optional(v.boolean()),
  members: v.optional(v.array(memberValidator)),
  messages: v.array(seedMessageValidator),
});

const MAX_MESSAGE_LENGTH = 4000;

// Convex runs in UTC; the UI only needs a stable clock label for new messages.
function formatClock(ts: number) {
  const date = new Date(ts);
  const hours = date.getUTCHours();
  const minutes = date.getUTCMinutes();
  const suffix = hours >= 12 ? "PM" : "AM";
  const displayHour = hours % 12 || 12;
  return `${displayHour}:${String(minutes).padStart(2, "0")} ${suffix}`;
}

function cleanText(text: string) {
  const trimmed = text.trim();
  if (!trimmed) throw new Error("Message cannot be empty");
  if (trimmed.length > MAX_MESSAGE_LENGTH) {
    throw new Error(`Message is limited to ${MAX_MESSAGE_LENGTH} characters`);
  }
  return trimmed;
}

// ============ Queries =================

/** Every thread with its messages, newest thread first. */
export const listThreads = query({
  args: {},
  handler: async (ctx) => {
    const threads = await ctx.db
      .query("inboxThreads")
      .withIndex("by_last_message")
      .order("desc")
      .collect();

    return await Promise.all(
      threads.map(async (thread) => {
        const messages = await ctx.db
          .query("inboxMessages")
          .withIndex("by_thread_created", (q) => q.eq("threadId", thread._id))
          .order("asc")
          .collect();
        return { ...thread, messages };
      }),
    );
  },
});

export const getThread = query({
  args: { externalId: v.string() },
  handler: async (ctx, args) => {
    const thread = await ctx.db
      .query("inboxThreads")
      .withIndex("by_external_id", (q) => q.eq("externalId", args.externalId))
      .unique();
    if (!thread) return null;

    const messages = await ctx.db
      .query("inboxMessages")
      .withIndex("by_thread_created", (q) => q.eq("threadId", thread._id))
      .order("asc")
      .collect();

    return { ...thread, messages };
  },
});

export const unreadCount = query({
  args: {},
  handler: async (ctx) => {
    const threads = await ctx.db
      .query("inboxThreads")
      .withIndex("by_last_message")
      .collect();
    return threads.reduce(
      (total, thread) => total + (thread.muted ? 0 : thread.unreadCount),
      0,
    );
  },
});

// ============ Mutations =================

export const sendMessage = mutation({
  args: {
    threadExternalId: v.string(),
    authorName: v.string(),
    authorAvatar: v.optional(v.string()),
    authorInitials: v.optional(v.string()),
    text: v.string(),
    // The client formats the clock label so it matches the user's timezone.
    timestamp: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const thread = await ctx.db
      .query("inboxThreads")
      .withIndex("by_external_id", (q) =>
        q.eq("externalId", args.threadExternalId),
      )
      .unique();
    if (!thread) throw new Error("Conversation not found");

    const text = cleanText(args.text);
    const now = Date.now();

    const messageId = await ctx.db.insert("inboxMessages", {
      threadId: thread._id,
      authorName: args.authorName,
      authorAvatar: args.authorAvatar,
      authorInitials: args.authorInitials,
      text,
      kind: "text",
      timestamp: args.timestamp ?? formatClock(now),
      createdAt: now,
    });

    await ctx.db.patch(thread._id, {
      summary: text,
      lastMessageAt: now,
      unreadCount: 0,
      updatedAt: now,
    });

    return messageId;
  },
});

export const markRead = mutation({
  args: { threadExternalId: v.string() },
  handler: async (ctx, args) => {
    const thread = await ctx.db
      .query("inboxThreads")
      .withIndex("by_external_id", (q) =>
        q.eq("externalId", args.threadExternalId),
      )
      .unique();
    if (!thread) return;
    if (thread.unreadCount === 0) return;
    await ctx.db.patch(thread._id, { unreadCount: 0 });
  },
});

export const setMuted = mutation({
  args: { threadExternalId: v.string(), muted: v.boolean() },
  handler: async (ctx, args) => {
    const thread = await ctx.db
      .query("inboxThreads")
      .withIndex("by_external_id", (q) =>
        q.eq("externalId", args.threadExternalId),
      )
      .unique();
    if (!thread) return;
    await ctx.db.patch(thread._id, { muted: args.muted });
  },
});

/**
 * Demo bootstrap: the UI owns the seed conversations, so the first client that
 * finds an empty inbox pushes INITIAL_INBOX here. Runs only when empty, which
 * keeps it safe to call on every app load.
 */
export const seed = mutation({
  args: { threads: v.array(seedThreadValidator) },
  handler: async (ctx, args) => {
    const existing = await ctx.db.query("inboxThreads").take(1);
    if (existing.length > 0) return { inserted: 0 };

    const now = Date.now();
    let inserted = 0;

    for (let index = 0; index < args.threads.length; index += 1) {
      const seedThread = args.threads[index];
      // Threads arrive newest-first; give each a descending lastMessageAt.
      const lastMessageAt = now - index * 60_000;
      const firstMessageAt =
        lastMessageAt - Math.max(seedThread.messages.length - 1, 0) * 60_000;

      const threadId = await ctx.db.insert("inboxThreads", {
        externalId: seedThread.externalId,
        kind: seedThread.kind,
        title: seedThread.title,
        avatar: seedThread.avatar,
        initials: seedThread.initials,
        ringClass: seedThread.ringClass,
        isBot: seedThread.isBot,
        botIcon: seedThread.botIcon,
        tag: seedThread.tag,
        tagStyleClass: seedThread.tagStyleClass,
        category: seedThread.category,
        channelLabel: seedThread.channelLabel,
        summary: seedThread.summary,
        lastMessageAt,
        unreadCount: seedThread.unreadCount ?? 0,
        muted: seedThread.muted ?? false,
        members: seedThread.members ?? [],
        createdAt: firstMessageAt,
        updatedAt: lastMessageAt,
      });

      for (let m = 0; m < seedThread.messages.length; m += 1) {
        const message = seedThread.messages[m];
        await ctx.db.insert("inboxMessages", {
          threadId,
          authorName: message.authorName,
          authorAvatar: message.authorAvatar,
          authorInitials: message.authorInitials,
          text: message.text,
          kind: message.kind ?? "text",
          callKind: message.callKind,
          callStatus: message.callStatus,
          timestamp: message.timestamp,
          createdAt: firstMessageAt + m * 60_000,
        });
      }

      inserted += 1;
    }

    return { inserted };
  },
});
