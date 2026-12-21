import { mutation, query } from "../../_shared/stub.ts";
import type { MutationCtx, QueryCtx } from "../../_shared/stub.ts";
import type { Id } from "../../_shared/stub.ts";
import { v, ConvexError } from "../../_shared/stub.ts";
import { assertCallParticipant, resolveCaller } from "./lib/callSecurity.ts";
import { shouldDeleteSignal } from "../../_shared/signalRetention.ts";

const callerArgs = {
  name: v.optional(v.string()),
  email: v.optional(v.string()),
};

const MAX_SDP_LENGTH = 100_000;
const MAX_SIGNALS_PER_SECOND = 100;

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
  callStatus: string,
  now: number,
) {
  const signals = await ctx.db
    .query("callSignals")
    .withIndex("by_call_created", (q) => q.eq("callId", callId))
    .order("asc")
    .collect();
  for (const signal of signals) {
    if (shouldDeleteSignal(signal, callStatus, now)) {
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
    // candidates or the hangup fired while leaving) never write orphan rows.
    // A call/participant that left or ended is a lifecycle race, not a bug:
    // return without writing instead of throwing, so the client never logs a
    // redacted "Server Error" for a signal that can no longer be delivered.
    const call = await findCallByKey(ctx, args.clientKey);
    if (!call) throw new ConvexError("Call not found");
    if (call.status === "ended") {
      return { signalId: null, skipped: "call-ended" as const };
    }

    const { participants, participant: sender } = await assertCallParticipant(
      ctx,
      call._id,
      caller,
    );
    if (sender.status === "left" || sender.status === "declined") {
      return { signalId: null, skipped: "sender-inactive" as const };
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
      return { signalId: null, skipped: "receiver-inactive" as const };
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
      await removeStaleSignals(ctx, call._id, call.status, now);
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

// ============ TURN Credentials =================

const PUBLIC_STUN = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  { urls: "stun:stun.cloudflare.com:3478" },
];

const STUN_ONLY = {
  iceServers: PUBLIC_STUN,
  turnConfigured: false,
} as const;

/** Base64 for a short binary digest (the default runtime has no `btoa`). */
function base64(bytes: Uint8Array) {
  const chars =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i] ?? 0;
    const b1 = bytes[i + 1];
    const b2 = bytes[i + 2];
    out += chars[b0 >> 2];
    out += chars[((b0 & 3) << 4) | ((b1 ?? 0) >> 4)];
    out += b1 === undefined ? "=" : chars[((b1 & 15) << 2) | ((b2 ?? 0) >> 6)];
    out += b2 === undefined ? "=" : chars[b2 & 63];
  }
  return out;
}

/**
 * TURN relay credentials, minted server-side so they never ship in the
 * browser bundle. Two deployment configurations are supported:
 * - `TURN_SECRET` + `TURN_DOMAIN`: coturn REST auth (short-lived HMAC user).
 * - `TURN_URLS` + `TURN_USERNAME` + `TURN_CREDENTIAL`: static credentials from
 *   a managed TURN provider (Metered, Twilio, Cloudflare; comma-separated URLs).
 * Without either, this returns public STUN only and calls stay direct P2P.
 */
export const getTurnCredentials = mutation({
  args: { ...callerArgs },
  handler: async (ctx, args) => {
    const staticUrls = (process.env.TURN_URLS ?? "")
      .split(",")
      .map((url) => url.trim())
      .filter(Boolean);
    const staticUsername = process.env.TURN_USERNAME?.trim();
    const staticCredential = process.env.TURN_CREDENTIAL?.trim();
    if (staticUrls.length > 0 && staticUsername && staticCredential) {
      return {
        iceServers: [
          ...PUBLIC_STUN,
          {
            urls: staticUrls,
            username: staticUsername,
            credential: staticCredential,
          },
        ],
        turnConfigured: true,
      };
    }

    const secret = process.env.TURN_SECRET?.trim();
    const domain = process.env.TURN_DOMAIN?.trim();
    if (!secret || !domain) return STUN_ONLY;

    const caller = await resolveCaller(ctx, args);
    if (!caller) {
      // TURN is optional: callers that cannot be resolved still get public STUN
      // instead of a server error that would break the whole room config.
      return STUN_ONLY;
    }

    const ttl = Math.min(
      Math.max(Number(process.env.TURN_TTL) || 3600, 60),
      86400,
    );
    const timestamp = Math.floor(Date.now() / 1000) + ttl;
    const identity = caller.email ?? caller.name;
    const username = `${timestamp}:${identity}`;

    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(secret),
      { name: "HMAC", hash: "SHA-1" },
      false,
      ["sign"],
    );
    const signature = await crypto.subtle.sign(
      "HMAC",
      key,
      encoder.encode(username),
    );
    const credential = base64(new Uint8Array(signature));

    const turnUrls = [
      `turn:${domain}:3478?transport=udp`,
      `turn:${domain}:3478?transport=tcp`,
      `turns:${domain}:443?transport=tcp`,
    ].map((urls) => ({ urls, username, credential }));

    return {
      iceServers: [...PUBLIC_STUN, ...turnUrls],
      turnConfigured: true,
      ttl,
    };
  },
});
