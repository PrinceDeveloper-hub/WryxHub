import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { isOwnedBy, resolveOwnerKey } from "./lib/ownerKey";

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

// Attachments are stored in Convex file storage; the URL is filled in on read.
const attachmentValidator = v.object({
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
});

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

/** Every thread with its messages, newest thread first. Scoped to one account. */
export const listThreads = query({
  args: { ownerKey: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const ownerKey = await resolveOwnerKey(ctx, args.ownerKey);
    if (!ownerKey) return [];
    const threads = (
      await ctx.db
        .query("inboxThreads")
        .withIndex("by_last_message")
        .order("desc")
        .collect()
    ).filter((thread) => isOwnedBy(thread, ownerKey));

    return await Promise.all(
      threads.map(async (thread) => {
        const messages = await ctx.db
          .query("inboxMessages")
          .withIndex("by_thread_created", (q) => q.eq("threadId", thread._id))
          .order("asc")
          .collect();
        const withUrls = await Promise.all(
          messages.map(async (message) =>
            message.attachment?.storageId
              ? {
                  ...message,
                  attachment: {
                    ...message.attachment,
                    url:
                      (await ctx.storage.getUrl(message.attachment.storageId)) ??
                      undefined,
                  },
                }
              : message,
          ),
        );
        return { ...thread, messages: withUrls };
      }),
    );
  },
});

/** One-time upload URL for attachments (images, video, files, voice notes). */
export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => await ctx.storage.generateUploadUrl(),
});

export const getThread = query({
  args: { externalId: v.string(), ownerKey: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const ownerKey = await resolveOwnerKey(ctx, args.ownerKey);
    const thread = await ctx.db
      .query("inboxThreads")
      .withIndex("by_external_id", (q) => q.eq("externalId", args.externalId))
      .unique();
    if (!thread || !isOwnedBy(thread, ownerKey)) return null;

    const messages = await ctx.db
      .query("inboxMessages")
      .withIndex("by_thread_created", (q) => q.eq("threadId", thread._id))
      .order("asc")
      .collect();

    return { ...thread, messages };
  },
});

export const unreadCount = query({
  args: { ownerKey: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const ownerKey = await resolveOwnerKey(ctx, args.ownerKey);
    if (!ownerKey) return 0;
    const threads = (
      await ctx.db.query("inboxThreads").withIndex("by_last_message").collect()
    ).filter((thread) => isOwnedBy(thread, ownerKey));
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
    ownerKey: v.optional(v.string()),
    authorName: v.string(),
    authorAvatar: v.optional(v.string()),
    authorInitials: v.optional(v.string()),
    /** Optional when an attachment carries the message. */
    text: v.optional(v.string()),
    // The client formats the clock label so it matches the user's timezone.
    timestamp: v.optional(v.string()),
    /** Quoted message when this message is a reply. */
    replyToMessageId: v.optional(v.id("inboxMessages")),
    attachment: v.optional(attachmentValidator),
  },
  handler: async (ctx, args) => {
    const ownerKey = await resolveOwnerKey(ctx, args.ownerKey);
    const thread = await ctx.db
      .query("inboxThreads")
      .withIndex("by_external_id", (q) =>
        q.eq("externalId", args.threadExternalId),
      )
      .unique();
    if (!thread || !isOwnedBy(thread, ownerKey)) {
      throw new Error("Conversation not found");
    }

    // An attachment may go without a caption.
    const text = args.attachment
      ? (args.text ?? "").trim().slice(0, MAX_MESSAGE_LENGTH)
      : cleanText(args.text ?? "");
    const now = Date.now();

    const messageId = await ctx.db.insert("inboxMessages", {
      threadId: thread._id,
      replyToMessageId: args.replyToMessageId,
      authorName: args.authorName,
      authorAvatar: args.authorAvatar,
      authorInitials: args.authorInitials,
      text,
      attachment: args.attachment,
      kind: "text",
      timestamp: args.timestamp ?? formatClock(now),
      createdAt: now,
    });

    await ctx.db.patch(thread._id, {
      summary: text || args.attachment?.name || "Attachment",
      lastMessageAt: now,
      unreadCount: 0,
      updatedAt: now,
    });

    return messageId;
  },
});

// Senders may edit their own message for five minutes only.
const EDIT_WINDOW_MS = 5 * 60 * 1000;

export const editMessage = mutation({
  args: {
    messageId: v.id("inboxMessages"),
    authorName: v.string(),
    text: v.string(),
  },
  handler: async (ctx, args) => {
    const message = await ctx.db.get(args.messageId);
    if (!message) throw new Error("Message not found");
    if (message.authorName !== args.authorName) {
      throw new Error("You can only edit your own messages");
    }
    if (message.deletedAt) throw new Error("This message was deleted");
    // The five-minute rule is enforced here, not only in the UI.
    if (Date.now() - message.createdAt > EDIT_WINDOW_MS) {
      throw new Error("Messages can only be edited within 5 minutes");
    }

    const text = cleanText(args.text);
    await ctx.db.patch(args.messageId, { text, editedAt: Date.now() });

    const thread = await ctx.db.get(message.threadId);
    if (thread) {
      await ctx.db.patch(thread._id, {
        summary: text,
        updatedAt: Date.now(),
      });
    }
    return args.messageId;
  },
});

export const deleteMessage = mutation({
  args: {
    messageId: v.id("inboxMessages"),
    authorName: v.string(),
  },
  handler: async (ctx, args) => {
    const message = await ctx.db.get(args.messageId);
    if (!message) throw new Error("Message not found");
    if (message.authorName !== args.authorName) {
      throw new Error("You can only delete your own messages");
    }
    // Soft delete: the row stays so replies that quote it still resolve.
    await ctx.db.patch(args.messageId, {
      deletedAt: Date.now(),
      text: "",
    });
    return args.messageId;
  },
});

export const markRead = mutation({
  args: { threadExternalId: v.string(), ownerKey: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const ownerKey = await resolveOwnerKey(ctx, args.ownerKey);
    const thread = await ctx.db
      .query("inboxThreads")
      .withIndex("by_external_id", (q) =>
        q.eq("externalId", args.threadExternalId),
      )
      .unique();
    if (!thread || !isOwnedBy(thread, ownerKey)) return;
    if (thread.unreadCount === 0) return;
    await ctx.db.patch(thread._id, { unreadCount: 0 });
  },
});

export const setMuted = mutation({
  args: {
    threadExternalId: v.string(),
    ownerKey: v.optional(v.string()),
    muted: v.boolean(),
  },
  handler: async (ctx, args) => {
    const ownerKey = await resolveOwnerKey(ctx, args.ownerKey);
    const thread = await ctx.db
      .query("inboxThreads")
      .withIndex("by_external_id", (q) =>
        q.eq("externalId", args.threadExternalId),
      )
      .unique();
    if (!thread || !isOwnedBy(thread, ownerKey)) return;
    await ctx.db.patch(thread._id, { muted: args.muted });
  },
});

/**
 * Demo bootstrap: the UI owns the seed conversations, so the first client that
 * finds its own inbox empty pushes INITIAL_INBOX here. Scoped per account, so a
 * second account starts empty too.
 */
export const seed = mutation({
  args: { ownerKey: v.optional(v.string()), threads: v.array(seedThreadValidator) },
  handler: async (ctx, args) => {
    const ownerKey = await resolveOwnerKey(ctx, args.ownerKey);
    if (!ownerKey) return { inserted: 0 };
    const existing = (await ctx.db.query("inboxThreads").collect()).filter((row) =>
      isOwnedBy(row, ownerKey),
    );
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
        ownerKey,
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
