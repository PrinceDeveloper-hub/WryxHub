import { action } from "./_generated/server";
import { anyApi } from "convex/server";
import { v } from "convex/values";

/**
 * Issues short-lived Jitsi JWTs from Convex. The JWT secret and app id never
 * leave the deployment; the browser only receives a signed, expiring token.
 */

function cleanDomain(value?: string) {
  return (value ?? "")
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/+$/, "")
    .toLocaleLowerCase();
}

function base64UrlEncode(input: string | ArrayBuffer) {
  const bytes =
    typeof input === "string"
      ? new TextEncoder().encode(input)
      : new Uint8Array(input);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function signJwt(payload: Record<string, unknown>, secret: string) {
  const encoder = new TextEncoder();
  const header = base64UrlEncode(
    JSON.stringify({ alg: "HS256", typ: "JWT" }),
  );
  const body = base64UrlEncode(JSON.stringify(payload));
  const unsigned = `${header}.${body}`;
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(unsigned),
  );
  return `${unsigned}.${base64UrlEncode(signature)}`;
}

export const getRoomConfig = action({
  args: {
    clientKey: v.string(),
    name: v.optional(v.string()),
    email: v.optional(v.string()),
    audioMuted: v.optional(v.boolean()),
    videoMuted: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const permission = (await ctx.runQuery(anyApi.calls.permissionFor, {
      clientKey: args.clientKey,
      name: args.name,
      email: args.email,
    })) as {
      allowed: boolean;
      role: string;
      participantStatus: string;
      jitsiRoomName: string | null;
      kind: "voice" | "video";
      title: string;
    };
    if (!permission.allowed || !permission.jitsiRoomName) {
      throw new Error(
        permission.participantStatus === "declined"
          ? "This call was declined"
          : "You are not allowed to join this call",
      );
    }

    const common = {
      roomName: permission.jitsiRoomName,
      kind: permission.kind,
      title: permission.title,
      callClientKey: args.clientKey,
      role: permission.role,
      startWithAudioMuted: args.audioMuted ?? false,
      startWithVideoMuted: args.videoMuted ?? permission.kind === "voice",
    };

    const domain = cleanDomain(process.env.JITSI_DOMAIN);
    const secret = process.env.JITSI_JWT_SECRET?.trim();
    if (!domain || !secret) {
      return {
        ...common,
        configured: false,
        domain: null,
        token: null,
        expiresAt: null,
        reason: !domain ? "jitsi-domain-missing" : "jitsi-secret-missing",
      } as const;
    }

    const appId = process.env.JITSI_APP_ID?.trim() || "wryxhub";
    const now = Math.floor(Date.now() / 1000);
    // One hour keeps long calls stable; the browser remounts Jitsi to apply a
    // fresh token during the final ten minutes (the IFrame API cannot update
    // a JWT in place).
    const expiresAt = now + 3600;
    const isHost = permission.role === "host";
    const token = await signJwt(
      {
        iss: appId,
        aud: appId,
        sub: domain,
        iat: now,
        nbf: now - 10,
        exp: expiresAt,
        room: permission.jitsiRoomName,
        user: {
          id: args.email || args.name || "guest",
          name: args.name || args.email || "Guest",
          email: args.email,
          moderator: isHost,
          role: isHost ? "moderator" : "participant",
          affiliation: isHost ? "owner" : "member",
        },
      },
      secret,
    );

    return {
      ...common,
      configured: true,
      domain,
      token,
      expiresAt,
      reason: null,
    } as const;
  },
});
