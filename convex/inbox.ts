import { mutation, query } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { v } from "convex/values";
import { canAccessInboxThread, resolveOwnerKey } from "./lib/ownerKey";
import { resolveCaller, ensureUserExists } from "./lib/callSecurity";
import { areUsersFriends } from "./lib/userHelpers";

// Inbox = direct messages + created groups ("Clan" in the UI).
// Every field here maps 1:1 to InboxMessage in src/types.ts.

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
    ).filter((thread) => canAccessInboxThread(thread, ownerKey));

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
    if (!thread || !canAccessInboxThread(thread, ownerKey)) return null;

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
    ).filter((thread) => canAccessInboxThread(thread, ownerKey));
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
    authorEmail: v.optional(v.string()),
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
    if (!thread || !canAccessInboxThread(thread, ownerKey)) {
      throw new Error("Conversation not found");
    }

    // Strict friend-request-first gate for 1:1 DMs.
    // Use ensureUserExists for both sender and recipient so fresh local accounts
    // can participate even before explicit registration.
    if (thread.kind === "dm") {
      const caller = await resolveCaller(ctx, {
        name: args.authorName,
        email: args.authorEmail,
      });

      // Ensure sender user exists (for fresh local accounts)
      if (!caller) {
        throw new Error("You must be signed in to message");
      }
      const senderUser = caller.userId
        ? await ctx.db.get(caller.userId)
        : await ensureUserExists(ctx, caller.email, caller.name);

      // Find the recipient user from dmUserIds or thread members
      const dmIds = thread.dmUserIds ?? [];
      let recipientUser: Doc<"users"> | null = null;

      // Try to find recipient by dmUserIds (works when both users have records)
      const senderId = senderUser?._id ? String(senderUser._id) : caller.userId ? String(caller.userId) : "";
      if (senderId) {
        for (const id of dmIds) {
          if (String(id) !== senderId) {
            const user = await ctx.db.get(id);
            if (user) {
              recipientUser = user;
              break;
            }
          }
        }
      }

      // Try to find recipient by matching name in thread members
      if (!recipientUser) {
        const allUsers = await ctx.db.query("users").collect();
        recipientUser =
          allUsers.find((user) => {
            if (caller.userId && String(user._id) === String(caller.userId)) return false;
            return thread.members.some(
              (member) =>
                member.name.toLowerCase() === user.name.toLowerCase() &&
                member.name.toLowerCase() !== (senderUser?.name ?? "").toLowerCase(),
            );
          }) ?? null;
      }

      // Create user record for recipient if not found
      if (!recipientUser) {
        // Find the recipient's info from thread members (excluding sender)
        const recipientMember = thread.members.find(
          (m) => m.name.toLowerCase() !== (senderUser?.name ?? "").toLowerCase()
        );
        if (recipientMember?.name) {
          recipientUser = await ensureUserExists(ctx, recipientMember.name);
        }
      }

      // Get user IDs for friend check
      const senderUserId = senderUser?._id;
      const recipientId = recipientUser?._id;

      if (!senderUserId || !recipientId || !(await areUsersFriends(ctx, senderUserId, recipientId))) {
        throw new Error("Accept friend request first to message or call");
      }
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
      unreadCount: (thread.unreadCount ?? 0) + 1,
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
    if (!thread || !canAccessInboxThread(thread, ownerKey)) return;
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
    if (!thread || !canAccessInboxThread(thread, ownerKey)) return;
    await ctx.db.patch(thread._id, { muted: args.muted });
  },
});

/**
 * One-time repair for older deployments that stored a separate DM thread per
 * friend (`dm-<pair>-<ownerKey>`). Each pair is merged into one shared thread
 * (`dm-<pair>`), all messages move to it, and both accounts get access. Safe to
 * call more than once.
 */
export const repairLegacyDmThreads = mutation({
  args: {},
  handler: async (ctx) => {
    const threads = await ctx.db.query("inboxThreads").collect();
    const groups = new Map<string, Doc<"inboxThreads">[]>();
    for (const thread of threads) {
      if (thread.kind !== "dm" || !thread.dmUserIds || thread.dmUserIds.length < 2) {
        continue;
      }
      const pairKey = thread.dmUserIds.map(String).sort().join("-");
      const list = groups.get(pairKey) ?? [];
      list.push(thread);
      groups.set(pairKey, list);
    }

    let repaired = 0;
    for (const [pairKey, rows] of groups) {
      const canonicalId = `dm-${pairKey}`;
      const sorted = [...rows].sort(
        (left, right) => (right.lastMessageAt ?? 0) - (left.lastMessageAt ?? 0),
      );
      const canonical = rows.find((row) => row.externalId === canonicalId) ?? sorted[0];
      if (!canonical) continue;

      const keys = new Set<string>();
      for (const row of rows) {
        if (row.ownerKey) keys.add(row.ownerKey);
        for (const key of row.participantOwnerKeys ?? []) keys.add(key);
        const legacyPrefix = `dm-${pairKey}-`;
        if (row.externalId.startsWith(legacyPrefix)) {
          const suffix = row.externalId.slice(legacyPrefix.length);
          if (suffix) keys.add(suffix);
        }
      }
      for (const userId of canonical.dmUserIds ?? []) {
        const user = await ctx.db.get(userId);
        if (!user) continue;
        if (user.ownerKey) keys.add(user.ownerKey);
        const emailKey = user.emailNormalized ?? user.email.trim().toLowerCase();
        if (emailKey) keys.add(emailKey);
      }
      keys.delete("");
      const participantOwnerKeys = Array.from(keys);

      for (const row of rows) {
        if (row._id === canonical._id) continue;
        const messages = await ctx.db
          .query("inboxMessages")
          .withIndex("by_thread_created", (q) => q.eq("threadId", row._id))
          .collect();
        for (const message of messages) {
          await ctx.db.patch(message._id, { threadId: canonical._id });
        }
        await ctx.db.delete(row._id);
      }

      const latest = await ctx.db
        .query("inboxMessages")
        .withIndex("by_thread_created", (q) => q.eq("threadId", canonical._id))
        .order("desc")
        .first();
      await ctx.db.patch(canonical._id, {
        externalId: canonicalId,
        ownerKey:
          canonical.ownerKey && participantOwnerKeys.includes(canonical.ownerKey)
            ? canonical.ownerKey
            : participantOwnerKeys[0],
        participantOwnerKeys,
        ...(latest
          ? { lastMessageAt: latest.createdAt, summary: latest.text || canonical.summary }
          : {}),
      });
      repaired += 1;
    }
    return { repaired };
  },
});

