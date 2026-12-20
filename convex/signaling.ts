import { mutation, query } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { v, ConvexError } from "convex/values";
import { assertCallParticipant, resolveCaller } from "./lib/callSecurity";

const callerArgs = {
  name: v.optional(v.string()),
  email: v.optional(v.string()),
};

const MAX_SDP_LENGTH = 100_000;
const MAX_SIGNALS_PER_SECOND = 100;
const SIGNAL_TTL_MS = 2 * 60 * 1000;

type ReadCtx = { db: QueryCtx["db"] };
type WriteCtx = { db: MutationCtx["db"] };

async function findCallByKey(ctx: ReadCtx, clientKey: string) {
  return await ctx.db
    .query("callRooms")
    .withIndex("by_client_key", (q) => q.eq("clientKey", clientKey))
    .unique();
}

/** Validates the payload for each signal type before it is stored. */
function validatePayload(type: string, payload: unknown) {
  // hangup/ready may legitimately arrive with a null/absent payload.
  const value = (
    payload && typeof payload === "object" ? payload : {}
  ) as Record<string, unknown>;
  if (type === "offer" || type === "answer") {
    const sdp = typeof value.sdp === "string" ? value.sdp : "";
    if (!sdp) {
      throw new ConvexError("Signaling payload is missing an SDP description");
    }
    if (sdp.length > MAX_SDP_LENGTH) {
      throw new ConvexError("SDP payload is too large");
    }
    if (!sdp.startsWith("v=0")) {
      throw new ConvexError("Malformed SDP payload");
    }
    return { sdp };
  }
  if (type === "ice-candidate") {
    // Nullable/empty candidates (end-of-gathering sentinels) must never be
    // stored; the client skips them before sending.
    const candidate =
      typeof value.candidate === "string" ? value.candidate.trim() : "";
    if (!candidate) {
      throw new ConvexError("ICE candidate is missing");
    }
    if (candidate.length > 4_000) {
      throw new ConvexError("ICE candidate is too large");
    }
    return {
      candidate,
      sdpMid: typeof value.sdpMid === "string" ? value.sdpMid : null,
      sdpMLineIndex:
        typeof value.sdpMLineIndex === "number" ? value.sdpMLineIndex : null,
      usernameFragment:
        typeof value.usernameFragment === "string"
          ? value.usernameFragment
          : null,
    };
  }
  if (type === "media-update") {
    const allowed: Record<string, boolean> = {};
    for (const key of ["isMuted", "isCameraOn", "isScreenSharing"] as const) {
      if (value[key] !== undefined) {
        if (typeof value[key] !== "boolean") {
          throw new ConvexError("Invalid media state payload");
        }
        allowed[key] = value[key] as boolean;
      }
    }
    return allowed;
  }
  // hangup/ready carry no data beyond the signal type
  return {};
}

async function removeStaleSignals(
  ctx: WriteCtx,
  callId: Id<"callRooms">,
  now: number,
) {
  const signals = await ctx.db
    .query("callSignals")
    .withIndex("by_call_created", (q) => q.eq("callId", callId))
    .order("asc")
    .collect();
  for (const signal of signals) {
    if (signal.processedAt || now - signal.createdAt > SIGNAL_TTL_MS) {
      await ctx.db.delete(signal._id);
    }
  }
}

// ============ Queries =================

/** Live subscription of unprocessed signals addressed to the caller. */
export const pendingSignals = query({
  args: { clientKey: v.string(), ...callerArgs },
  handler: async (ctx, args) => {
    const caller = await resolveCaller(ctx, args);
    if (!caller) return [];
    const call = await findCallByKey(ctx, args.clientKey);
    if (!call || call.status === "ended") return [];

    let selfId: string;
    try {
      const { participant } = await assertCallParticipant(
        ctx,
        call._id,
        caller,
      );
      selfId = String(participant._id);
    } catch {
      return [];
    }

    const rows = await ctx.db
      .query("callSignals")
      .withIndex("by_call_receiver", (q) =>
        q.eq("callId", call._id).eq("receiverId", selfId),
      )
      .order("asc")
      .collect();

    return rows
      .filter((signal) => !signal.processedAt)
      .map((signal) => ({
        _id: signal._id,
        senderId: signal.senderId,
        senderName: signal.senderName,
        type: signal.type,
        payload: signal.payload,
        createdAt: signal.createdAt,
      }));
  },
});

// ============ Mutations =================

/** Send a validated signaling message to another participant in the call. */
export const sendSignal = mutation({
  args: {
    clientKey: v.string(),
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
    ...callerArgs,
  },
  handler: async (ctx, args) => {
    // Auth: resolve the caller from the verified identity (or the local
    // name/email fallback) and fail with a descriptive application error —
    // plain Errors are sanitized to a generic "Server Error" in prod.
    const caller = await resolveCaller(ctx, args);
    if (!caller) {
      throw new ConvexError("You must be signed in to send signals");
    }
    // Target checks run before any insert so stale signals (e.g. trailing ICE
    // candidates arriving after the call ended) never write orphan rows.
    const call = await findCallByKey(ctx, args.clientKey);
    if (!call) throw new ConvexError("Call not found");
    if (call.status === "ended") {
      throw new ConvexError("Call has already ended");
    }

    const { participants, participant: sender } = await assertCallParticipant(
      ctx,
      call._id,
      caller,
    );
    if (sender.status === "left" || sender.status === "declined") {
      throw new ConvexError("You are not active in this call");
    }
    if (String(sender._id) === args.receiverId) {
      throw new ConvexError("Cannot signal yourself");
    }
    const receiver = participants.find(
      (person) => String(person._id) === args.receiverId,
    );
    if (!receiver) {
      throw new ConvexError("Receiver is not a participant in this call");
    }
    if (receiver.status === "left" || receiver.status === "declined") {
      throw new ConvexError("Receiver is not active in this call");
    }

    const validated = validatePayload(args.type, args.payload);

    const now = Date.now();
    const recent = await ctx.db
      .query("callSignals")
      .withIndex("by_call_sender", (q) =>
        q
          .eq("callId", call._id)
          .eq("senderId", String(sender._id))
          .gt("createdAt", now - 1000),
      )
      .collect();
    if (recent.length >= MAX_SIGNALS_PER_SECOND) {
      throw new ConvexError("Signaling rate limit exceeded");
    }

    if (Math.random() < 0.05) {
      await removeStaleSignals(ctx, call._id, now);
    }

    const signalId = await ctx.db.insert("callSignals", {
      callId: call._id,
      senderId: String(sender._id),
      senderName: sender.name,
      receiverId: args.receiverId,
      type: args.type,
      payload: validated,
      createdAt: now,
    });

    return { signalId };
  },
});

/** Acknowledge processed signals; only their receiver can do so. */
export const acknowledgeSignals = mutation({
  args: {
    clientKey: v.string(),
    signalIds: v.array(v.string()),
    ...callerArgs,
  },
  handler: async (ctx, args) => {
    if (args.signalIds.length === 0 || args.signalIds.length > 200) return;
    const caller = await resolveCaller(ctx, args);
    if (!caller) return;
    const call = await findCallByKey(ctx, args.clientKey);
    if (!call) return;
    let selfId: string;
    try {
      const { participant } = await assertCallParticipant(ctx, call._id, caller);
      selfId = String(participant._id);
    } catch {
      return;
    }
    const now = Date.now();
    for (const rawId of args.signalIds) {
      const signal = await ctx.db.get(rawId as Id<"callSignals">);
      if (!signal) continue;
      if (signal.receiverId !== selfId || signal.callId !== call._id) continue;
      if (!signal.processedAt) {
        await ctx.db.patch(signal._id, { processedAt: now });
      }
    }
  },
});

/** Delete all signaling rows for a call (used when a call ends). */
export const cleanupCallSignals = mutation({
  args: { clientKey: v.string(), ...callerArgs },
  handler: async (ctx, args) => {
    const caller = await resolveCaller(ctx, args);
    if (!caller) return;
    const call = await findCallByKey(ctx, args.clientKey);
    if (!call) return;
    try {
      await assertCallParticipant(ctx, call._id, caller);
    } catch {
      return;
    }
    const signals = await ctx.db
      .query("callSignals")
      .withIndex("by_call_created", (q) => q.eq("callId", call._id))
      .collect();
    for (const signal of signals) {
      await ctx.db.delete(signal._id);
    }
  },
});
